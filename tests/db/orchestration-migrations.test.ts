import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import {
  applyDatabaseMigrations,
  DATABASE_MIGRATIONS,
} from '../../src/db/migrations/runner';
import type { SqlMigration } from '../../src/db/migrations/20261209_001_orchestration_core';
import { PostgresToolPolicy } from '../../src/tools/postgresPolicy';

const databaseUrl = process.env.HAL_MIGRATION_TEST_DATABASE_URL ||
  (process.env.CI === 'true' ? process.env.DATABASE_URL : undefined);
const suite = databaseUrl ? describe : describe.skip;

suite('PostgreSQL checksummed orchestration migrations', () => {
  const schema = `orchestration_migration_test_${randomUUID().replace(/-/g, '')}`;
  let adminPool: Pool;
  let migrationPool: Pool;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: databaseUrl });
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    migrationPool = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schema}`,
      max: 2,
    });
  }, 20_000);

  afterAll(async () => {
    await migrationPool?.end();
    if (adminPool) {
      await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await adminPool.end();
    }
  }, 20_000);

  it('creates the orchestration tables and journals the exact checksums', async () => {
    const result = await applyDatabaseMigrations(migrationPool);
    expect(result.applied.map((migration) => migration.id)).toEqual(
      DATABASE_MIGRATIONS.map((migration) => migration.id)
    );
    expect(result.applied[0].checksum).toMatch(/^[a-f0-9]{64}$/);

    const tables = await migrationPool.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = $1 ORDER BY table_name`,
      [schema]
    );
    const names = new Set(tables.rows.map((row) => row.table_name));
    for (const name of [
      'app_schema_migrations',
      'capability_definitions',
      'workflow_definitions',
      'workflow_runs',
      'workflow_steps',
      'commands',
      'approvals',
      'execution_receipts',
      'internal_threads',
      'internal_thread_participants',
      'internal_messages',
      'internal_message_revisions',
      'internal_mentions',
      'internal_notifications',
      'internal_escalations',
      'internal_escalation_events',
      'external_conversations',
      'external_conversation_participants',
      'external_messages',
      'external_message_content_versions',
      'communication_policy_decisions',
      'business_profiles',
      'proof_assets',
      'sites',
      'site_versions',
      'pages',
      'sections',
      'media_assets',
      'site_deployments',
      'tool_runs',
      'tool_evidence',
      'tool_budget_buckets',
      'tool_budget_reservations',
    ]) {
      expect(names.has(name), `missing table ${name}`).toBe(true);
    }

    const journal = await migrationPool.query(
      'SELECT migration_id, checksum, description FROM app_schema_migrations'
    );
    expect(journal.rows).toHaveLength(DATABASE_MIGRATIONS.length);
    expect(journal.rows[0].checksum).toBe(result.applied[0].checksum);
  }, 20_000);

  it('is idempotent when the same migration set is applied again', async () => {
    const result = await applyDatabaseMigrations(migrationPool);
    expect(result.applied).toEqual([]);
    expect(result.alreadyApplied).toBe(DATABASE_MIGRATIONS.length);
  });

  it('registers territory discovery as a low-risk global capability and honors tenant overrides', async () => {
    const registered = await migrationPool.query(
      `SELECT capability_id, risk_level, requires_approval, handler_name, enabled, frozen
       FROM capability_definitions
       WHERE contractor_id IS NULL AND capability_id = $1 AND version = 1`,
      ['tool.territory_search.run']
    );
    expect(registered.rows).toHaveLength(1);
    expect(registered.rows[0]).toMatchObject({
      capability_id: 'tool.territory_search.run',
      risk_level: 'low',
      requires_approval: false,
      handler_name: 'territory_search',
      enabled: true,
      frozen: true,
    });

    const policy = new PostgresToolPolicy(migrationPool);
    const request = {
      workspaceId: 'tenant-a',
      actor: { type: 'human' as const, id: 'owner-a', permissions: [] as string[] },
      capability: 'tool.territory_search.run',
      risk: 'read' as const,
      requiresApproval: false,
    };
    await expect(policy.authorize(request)).resolves.toMatchObject({
      decision: 'allow',
      policy: 'tool.capability.allowed',
    });

    await migrationPool.query(
      `INSERT INTO capability_definitions (
        id, contractor_id, capability_id, version, name, description,
        risk_level, requires_approval, handler_name, enabled
      ) VALUES (
        'tenant-a-territory-search-v2', 'tenant-a', 'tool.territory_search.run', 2,
        'Territory discovery disabled', 'Workspace-level disable must override the global grant.',
        'low', false, 'territory_search', false
      )`
    );
    await expect(policy.authorize(request)).resolves.toMatchObject({
      decision: 'deny',
      policy: 'tool.capability.not_registered',
    });
    await expect(policy.authorize({
      ...request,
      workspaceId: 'tenant-b',
    })).resolves.toMatchObject({
      decision: 'allow',
      policy: 'tool.capability.allowed',
    });
  });

  it('refuses edits to a migration after it has been applied', async () => {
    const changed = DATABASE_MIGRATIONS.map((migration) => ({
      ...migration,
      sql: migration.sql + '\n-- changed after application',
    }));
    await expect(applyDatabaseMigrations(migrationPool, changed))
      .rejects.toThrow(/checksum mismatch/);

    const journal = await migrationPool.query(
      'SELECT migration_id, checksum FROM app_schema_migrations'
    );
    expect(journal.rows).toHaveLength(DATABASE_MIGRATIONS.length);
  });

  it('rolls back both DDL and journal writes if a migration fails', async () => {
    const broken: SqlMigration = {
      id: '20261209_999_test_rollback',
      description: 'Test that DDL and journal updates share one transaction.',
      sql: 'CREATE TABLE must_rollback (id TEXT PRIMARY KEY); THIS IS NOT VALID SQL;',
    };
    await expect(applyDatabaseMigrations(migrationPool, [broken])).rejects.toBeDefined();

    const table = await migrationPool.query(
      `SELECT to_regclass($1) AS table_ref`,
      [`${schema}.must_rollback`]
    );
    expect(table.rows[0].table_ref).toBeNull();

    const journal = await migrationPool.query(
      'SELECT 1 FROM app_schema_migrations WHERE migration_id = $1',
      [broken.id]
    );
    expect(journal.rows).toHaveLength(0);
  });


  it('keeps external message content versions append-only', async () => {
    await migrationPool.query(
      `INSERT INTO external_message_content_versions (
        id, contractor_id, message_id, version, body_encrypted, content_hash, created_by_type
      ) VALUES ('content-v1', 'tenant-a', 'message-a', 1, 'ciphertext', 'hash-v1', 'human')`
    );
    await expect(migrationPool.query(
      "UPDATE external_message_content_versions SET body_encrypted = 'changed' WHERE id = 'content-v1'"
    )).rejects.toMatchObject({ code: '55000' });
    await expect(migrationPool.query(
      "DELETE FROM external_message_content_versions WHERE id = 'content-v1'"
    )).rejects.toMatchObject({ code: '55000' });
  });

  it('refuses to run after an applied migration has been removed from the registry', async () => {
    await expect(applyDatabaseMigrations(migrationPool, []))
      .rejects.toThrow(/missing from the source registry/);
  });

  it('enforces tenant-scoped command idempotency without blocking another tenant', async () => {
    const insert = `INSERT INTO commands (
      id, contractor_id, capability_id, requested_by_type, source,
      correlation_id, idempotency_key, input_json, input_hash, policy_status
    ) VALUES ($1, $2, 'lead.qualify', 'human', 'test', $3, 'same-key', '{}'::jsonb, 'hash', 'allowed')`;
    await migrationPool.query(insert, ['cmd-tenant-a', 'tenant-a', 'corr-a']);
    await migrationPool.query(insert, ['cmd-tenant-b', 'tenant-b', 'corr-b']);

    await expect(migrationPool.query(insert, ['cmd-tenant-a-duplicate', 'tenant-a', 'corr-a2']))
      .rejects.toMatchObject({ code: '23505' });
  });


  it('freezes activated workflow definitions and forbids reactivation after retirement', async () => {
    await migrationPool.query(
      `INSERT INTO workflow_definitions (
        id, workflow_key, version, name, status, definition_json, definition_hash
      ) VALUES ('wf-a-v1', 'lead_qualification', 1, 'Lead qualification', 'draft', '{}'::jsonb, 'hash-v1')`
    );
    await migrationPool.query(
      "UPDATE workflow_definitions SET status = 'active', activated_at = NOW() WHERE id = 'wf-a-v1'"
    );
    await expect(migrationPool.query(
      "UPDATE workflow_definitions SET definition_json = '{\"changed\":true}'::jsonb WHERE id = 'wf-a-v1'"
    )).rejects.toMatchObject({ code: '55000' });
    await expect(migrationPool.query(
      "UPDATE workflow_definitions SET status = 'draft' WHERE id = 'wf-a-v1'"
    )).rejects.toMatchObject({ code: '55000' });

    await migrationPool.query(
      "UPDATE workflow_definitions SET status = 'retired' WHERE id = 'wf-a-v1'"
    );
    await expect(migrationPool.query(
      "UPDATE workflow_definitions SET status = 'active' WHERE id = 'wf-a-v1'"
    )).rejects.toMatchObject({ code: '55000' });
    await expect(migrationPool.query(
      "DELETE FROM workflow_definitions WHERE id = 'wf-a-v1'"
    )).rejects.toMatchObject({ code: '55000' });
  });

  it('freezes enabled capability contracts while still permitting the capability to be disabled', async () => {
    await migrationPool.query(
      `INSERT INTO capability_definitions (
        id, capability_id, version, name, description, risk_level, handler_name
      ) VALUES ('cap-lead-qualify-v1', 'lead.qualify', 1, 'Qualify lead', 'Read-only qualification', 'low', 'lead.qualify.v1')`
    );
    await migrationPool.query(
      "UPDATE capability_definitions SET enabled = true WHERE id = 'cap-lead-qualify-v1'"
    );
    const enabled = await migrationPool.query(
      "SELECT frozen FROM capability_definitions WHERE id = 'cap-lead-qualify-v1'"
    );
    expect(enabled.rows[0].frozen).toBe(true);

    await expect(migrationPool.query(
      "UPDATE capability_definitions SET idempotent = true WHERE id = 'cap-lead-qualify-v1'"
    )).rejects.toMatchObject({ code: '55000' });

    await migrationPool.query(
      "UPDATE capability_definitions SET enabled = false WHERE id = 'cap-lead-qualify-v1'"
    );
    await expect(migrationPool.query(
      "UPDATE capability_definitions SET name = 'Mutated' WHERE id = 'cap-lead-qualify-v1'"
    )).rejects.toMatchObject({ code: '55000' });
    await expect(migrationPool.query(
      "DELETE FROM capability_definitions WHERE id = 'cap-lead-qualify-v1'"
    )).rejects.toMatchObject({ code: '55000' });
  });

  it('requires active workflow-step leases to include owner, token and expiry', async () => {
    await expect(migrationPool.query(
      `INSERT INTO workflow_steps
       (id, contractor_id, workflow_run_id, step_key, capability_id, status, input_hash)
       VALUES ('step-no-lease', 'tenant-a', 'run-a', 'send', 'communication.email.send', 'running', 'hash')`
    )).rejects.toMatchObject({ code: '23514' });
  });
});
