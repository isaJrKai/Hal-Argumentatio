import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { SqlMigration } from './20261209_001_orchestration_core';
import { orchestrationCoreMigration } from './20261209_001_orchestration_core';
import { internalCommunicationsMigration } from './20261209_002_internal_communications';
import { externalCommunicationsMigration } from './20261209_003_external_communications';
import { workflowExecutionSafetyMigration } from './20261209_004_workflow_execution_safety';
import { safeCapabilityRegistryMigration } from './20261210_005_seed_safe_capabilities';
import { siteBuilderContentModelMigration } from './20261210_006_site_builder_content_model';
import { toolExecutionEvidenceMigration } from './20261210_007_tool_execution_evidence';
import { territorySearchCapabilityMigration } from './20261211_008_territory_search_capability';

export interface MigrationResult {
  applied: Array<{ id: string; checksum: string }>;
  alreadyApplied: number;
}

export const DATABASE_MIGRATIONS: readonly SqlMigration[] = [
  orchestrationCoreMigration,
  internalCommunicationsMigration,
  externalCommunicationsMigration,
  workflowExecutionSafetyMigration,
  safeCapabilityRegistryMigration,
  siteBuilderContentModelMigration,
  toolExecutionEvidenceMigration,
  territorySearchCapabilityMigration,
];

const MIGRATION_JOURNAL_SQL = `
  CREATE TABLE IF NOT EXISTS app_schema_migrations (
    migration_id TEXT PRIMARY KEY,
    checksum TEXT NOT NULL,
    description TEXT NOT NULL,
    applied_by TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`;

function checksumMigration(migration: SqlMigration): string {
  return createHash('sha256').update(migration.sql, 'utf8').digest('hex');
}

function validateMigrationSet(migrations: readonly SqlMigration[]): void {
  const ids = new Set<string>();
  for (const migration of migrations) {
    if (!/^[0-9]{8}_[0-9]{3}_[a-z0-9_]+$/.test(migration.id)) {
      throw new Error(`Invalid migration identifier: ${migration.id}`);
    }
    if (ids.has(migration.id)) {
      throw new Error(`Duplicate database migration identifier: ${migration.id}`);
    }
    if (!migration.description.trim() || !migration.sql.trim()) {
      throw new Error(`Migration ${migration.id} must include a description and SQL.`);
    }
    ids.add(migration.id);
  }
  for (let index = 1; index < migrations.length; index++) {
    if (migrations[index - 1].id >= migrations[index].id) {
      throw new Error('Database migrations must be supplied in ascending identifier order.');
    }
  }
}

/**
 * Apply additive SQL migrations under one PostgreSQL transaction and advisory
 * lock. The checksum journal prevents edits to an already-applied migration.
 *
 * This runner is explicit: server startup does not invoke it and no production
 * schema is changed until an operator runs the migration command deliberately.
 */
export async function applyDatabaseMigrations(
  pool: Pick<Pool, 'connect'>,
  migrations: readonly SqlMigration[] = DATABASE_MIGRATIONS,
  options: { appliedBy?: string } = {}
): Promise<MigrationResult> {
  validateMigrationSet(migrations);
  const client: PoolClient = await pool.connect();
  const applied: MigrationResult['applied'] = [];
  let alreadyApplied = 0;

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(20261209, 1001)');
    await client.query(MIGRATION_JOURNAL_SQL);

    const existing = await client.query<{ migration_id: string; checksum: string }>(
      'SELECT migration_id, checksum FROM app_schema_migrations FOR UPDATE'
    );
    const appliedById = new Map(existing.rows.map((row) => [row.migration_id, row.checksum]));
    const registeredIds = new Set(migrations.map((migration) => migration.id));
    const removedFromRegistry = existing.rows
      .map((row) => row.migration_id)
      .filter((migrationId) => !registeredIds.has(migrationId));
    if (removedFromRegistry.length > 0) {
      throw new Error(
        `Applied migrations are missing from the source registry: ${removedFromRegistry.join(', ')}. Restore the original migration files; never delete migration history.`
      );
    }

    for (const migration of migrations) {
      const checksum = checksumMigration(migration);
      const previousChecksum = appliedById.get(migration.id);

      if (previousChecksum) {
        if (previousChecksum !== checksum) {
          throw new Error(
            `Applied migration ${migration.id} has a checksum mismatch. Restore the original migration or create a new forward migration.`
          );
        }
        alreadyApplied++;
        continue;
      }

      await client.query(migration.sql);
      await client.query(
        `INSERT INTO app_schema_migrations (migration_id, checksum, description, applied_by)
         VALUES ($1, $2, $3, $4)`,
        [
          migration.id,
          checksum,
          migration.description,
          options.appliedBy || process.env.RELEASE_SHA || process.env.GITHUB_SHA || 'manual',
        ]
      );
      applied.push({ id: migration.id, checksum });
    }

    await client.query('COMMIT');
    return { applied, alreadyApplied };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
