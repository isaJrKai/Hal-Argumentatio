import 'dotenv/config';
import { createPool } from '../src/db/index';
import { applyDatabaseMigrations } from '../src/db/migrations/runner';
import { createDefaultWorkflowHandlers } from '../src/orchestration/worker/handlers';
import { startWorkflowWorker } from '../src/orchestration/worker/runtime';
import { startHermesQueueWorker } from '../src/services/hermesQueueWorker';

function readInteger(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
}

async function main(): Promise<void> {
  const pool = createPool();
  if (!pool) {
    throw new Error('PostgreSQL is required for the orchestration worker.');
  }

  try {
    // The web process has already bootstrapped core tables and passed readiness.
    // Apply only immutable, checksummed, additive orchestration migrations here;
    // the advisory-locked journal makes concurrent/restarted startup safe.
    const migrationResult = await applyDatabaseMigrations(pool, undefined, {
      appliedBy: process.env.RELEASE_SHA || process.env.GITHUB_SHA || 'render-release',
    });
    console.info('[HAL workflow worker] Database migrations verified.', {
      applied: migrationResult.applied.map((migration) => migration.id),
      alreadyApplied: migrationResult.alreadyApplied,
    });

    const journal = await pool.query<{ migration_id: string }>(
      'SELECT migration_id FROM app_schema_migrations ORDER BY migration_id'
    );
    const requiredMigration = '20261210_005_seed_safe_capabilities';
    if (!journal.rows.some((row) => row.migration_id === requiredMigration)) {
      throw new Error(`Required migration ${requiredMigration} is not recorded after migration.`);
    }

    const readiness = await pool.query<{
      contractors: string | null;
      work_tasks: string | null;
      work_events: string | null;
      workflow_steps: string | null;
      capability_definitions: string | null;
      worker_heartbeats: string | null;
    }>(
      `SELECT
        to_regclass('public.contractors')::text AS contractors,
        to_regclass('public.work_tasks')::text AS work_tasks,
        to_regclass('public.work_events')::text AS work_events,
        to_regclass('public.workflow_steps')::text AS workflow_steps,
        to_regclass('public.capability_definitions')::text AS capability_definitions,
        to_regclass('public.worker_heartbeats')::text AS worker_heartbeats`
    );
    const tables = readiness.rows[0];
    if (!tables || Object.values(tables).some((value) => !value)) {
      throw new Error('Required HAL PostgreSQL tables are missing. Worker startup is blocked.');
    }

    const controller = new AbortController();
    const stop = (signal: NodeJS.Signals) => {
      console.info('[HAL workflow worker] Shutdown requested.', { signal });
      controller.abort();
    };
    process.once('SIGTERM', () => stop('SIGTERM'));
    process.once('SIGINT', () => stop('SIGINT'));

    const workerId = process.env.HAL_WORKER_ID || `hal-worker:${process.env.HOSTNAME || process.pid}`;
    const pollIntervalMs = readInteger('HAL_WORKER_POLL_INTERVAL_MS', 1000, 250, 30000);
    const batchSize = readInteger('HAL_WORKER_BATCH_SIZE', 5, 1, 20);
    const leaseSeconds = readInteger('HAL_WORKER_LEASE_SECONDS', 120, 30, 900);

    console.info('[HAL workflow worker] Started.', {
      workerId,
      pollIntervalMs,
      batchSize,
      leaseSeconds,
      enabledHandlers: ['workspace_context_read', 'task_create'],
      hermesTaskQueue: 'enabled',
      hermesTaskTypes: ['hermes_lab_asset', 'hermes_agent_task'],
      externalMessaging: false,
    });

    await Promise.all([
      startWorkflowWorker(pool, createDefaultWorkflowHandlers(), {
        workerId,
        pollIntervalMs,
        batchSize,
        leaseSeconds,
        signal: controller.signal,
      }),
      startHermesQueueWorker({
        workerId: `${workerId}:hermes-queue`,
        pollIntervalMs: readInteger('HAL_HERMES_QUEUE_POLL_INTERVAL_MS', 750, 250, 30000),
        batchSize: readInteger('HAL_HERMES_QUEUE_BATCH_SIZE', 1, 1, 5),
        signal: controller.signal,
      }),
    ]);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('[HAL workflow worker] Startup or runtime failure.', {
    errorName: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message.slice(0, 400) : 'Unknown worker failure',
  });
  process.exitCode = 1;
});
