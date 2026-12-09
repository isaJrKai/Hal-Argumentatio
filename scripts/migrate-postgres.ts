import { applyDatabaseMigrations } from '../src/db/migrations/runner';
import { getPostgresPool } from '../src/db/postgres';

async function main(): Promise<void> {
  const pool = getPostgresPool();
  if (!pool) {
    throw new Error('PostgreSQL is not configured. Set DATABASE_URL, NEON_DATABASE_URL or SQL_HOST credentials.');
  }

  try {
    const result = await applyDatabaseMigrations(pool, undefined, {
      appliedBy: process.env.RELEASE_SHA || process.env.GITHUB_SHA || 'operator-cli',
    });
    process.stdout.write(JSON.stringify({
      success: true,
      appliedCount: result.applied.length,
      alreadyApplied: result.alreadyApplied,
      migrations: result.applied.map((migration) => ({
        id: migration.id,
        checksum: migration.checksum,
      })),
    }, null, 2) + '\n');
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('[HAL DB migrations] Failed.', {
    errorName: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message : 'Unknown migration error',
  });
  process.exitCode = 1;
});
