import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { Pool } from 'pg';
import { applyDatabaseMigrations } from '../../src/db/migrations/runner';
import { canonicalJson } from '../../src/orchestration/domain/approval';
import { createDefaultWorkflowHandlers } from '../../src/orchestration/worker/handlers';
import { runWorkflowWorkerTick } from '../../src/orchestration/worker/runtime';

const databaseUrl = process.env.HAL_WORKER_TEST_DATABASE_URL ||
  (process.env.CI === 'true' ? process.env.DATABASE_URL : undefined);
const suite = databaseUrl ? describe : describe.skip;

function hash(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex');
}

suite('PostgreSQL durable workflow worker', () => {
  const schema = `workflow_worker_test_${randomUUID().replace(/-/g, '')}`;
  let adminPool: Pool;
  let pool: Pool;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: databaseUrl });
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    pool = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schema}`,
      max: 6,
    });
    await applyDatabaseMigrations(pool);
    await pool.query(`
      CREATE TABLE contractors (
        id TEXT PRIMARY KEY,
        company_name TEXT NOT NULL,
        city TEXT NOT NULL,
        service_type TEXT NOT NULL,
        role TEXT NOT NULL,
        account_status TEXT NOT NULL
      );
      CREATE TABLE work_tasks (
        id TEXT PRIMARY KEY,
        contractor_id TEXT NOT NULL,
        task_type TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL,
        priority TEXT NOT NULL,
        assigned_worker TEXT NOT NULL,
        entity_type TEXT,
        entity_id TEXT,
        correlation_id TEXT,
        input JSONB,
        attempt_count INTEGER NOT NULL,
        max_attempts INTEGER NOT NULL,
        requires_approval BOOLEAN NOT NULL,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL
      );
      CREATE TABLE work_events (
        id TEXT PRIMARY KEY,
        contractor_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        actor_type TEXT NOT NULL,
        actor_id TEXT,
        source_module TEXT NOT NULL,
        correlation_id TEXT,
        summary TEXT NOT NULL,
        payload JSONB,
        occurred_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL
      );
    `);
    await pool.query(
      `INSERT INTO contractors (id, company_name, city, service_type, role, account_status)
       VALUES ('tenant-worker-a', 'Test Workspace A', 'Kampala', 'agency', 'owner', 'active')`
    );
  }, 30_000);

  afterAll(async () => {
    await pool?.end();
    if (adminPool) {
      await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await adminPool.end();
    }
  }, 30_000);

  it('executes dependency-ordered read and task steps with receipts and tenant-bound task events', async () => {
    const runId = randomUUID();
    const correlationId = randomUUID();
    const readStepId = randomUUID();
    const taskStepId = randomUUID();
    const readInput = {};
    const taskInput = {
      title: 'Review new supplier enquiry',
      taskType: 'supplier_follow_up',
      description: 'Check availability and reply to the buyer.',
      priority: 'high',
    };

    await pool.query(
      `INSERT INTO workflow_definitions (
        id, contractor_id, workflow_key, version, name, status,
        definition_json, definition_hash, created_by, activated_at
      ) VALUES ($1, 'tenant-worker-a', $2, 1, 'Worker test', 'active', '{}'::jsonb, 'test-hash', 'owner-a', NOW())`,
      [randomUUID(), `worker_test_${runId.replace(/-/g, '')}`]
    );
    await pool.query(
      `INSERT INTO workflow_runs (
        id, contractor_id, definition_id, definition_version, trigger_type,
        correlation_id, idempotency_key, status, input_json, context_json,
        created_by_type, created_by_id
      ) VALUES ($1, 'tenant-worker-a', $2, 1, 'test', $3, $4, 'queued', '{}'::jsonb, '{}'::jsonb, 'human', 'owner-a')`,
      [runId, 'definition-placeholder', correlationId, `worker-${runId}`]
    ).catch(async (error) => {
      if (error?.code !== '23503') throw error;
      await pool.query(
        `INSERT INTO workflow_definitions (
          id, contractor_id, workflow_key, version, name, status,
          definition_json, definition_hash, created_by, activated_at
        ) VALUES ('definition-placeholder', 'tenant-worker-a', $1, 1, 'Worker test', 'active', '{}'::jsonb, 'test-hash', 'owner-a', NOW())
        ON CONFLICT (id) DO NOTHING`,
        [`placeholder_${runId.replace(/-/g, '')}`]
      );
      await pool.query(
        `UPDATE workflow_runs SET definition_id = 'definition-placeholder' WHERE id = $1 AND contractor_id = 'tenant-worker-a'`,
        [runId]
      );
    });

    await pool.query(
      `INSERT INTO workflow_steps (
        id, contractor_id, workflow_run_id, step_key, capability_id,
        status, input_json, input_hash, attempt_count, max_attempts,
        available_at, depends_on_keys, condition_json, created_at, updated_at
      ) VALUES
        ($1, 'tenant-worker-a', $3, 'read_workspace', 'workspace.context.read',
         'queued', $4::jsonb, $5, 0, 3, NOW(), ARRAY[]::TEXT[], NULL, NOW(), NOW()),
        ($2, 'tenant-worker-a', $3, 'create_task', 'task.create',
         'queued', $6::jsonb, $7, 0, 3, NOW(), ARRAY['read_workspace']::TEXT[],
         $8::jsonb, NOW(), NOW())`,
      [
        readStepId,
        taskStepId,
        runId,
        JSON.stringify(readInput),
        hash(readInput),
        JSON.stringify(taskInput),
        hash(taskInput),
        JSON.stringify({
          path: 'steps.read_workspace.output.workspace.city',
          operator: 'eq',
          value: 'Kampala',
        }),
      ]
    );

    const handlers = createDefaultWorkflowHandlers();
    const first = await runWorkflowWorkerTick(pool, handlers, { workerId: 'worker-test-a', batchSize: 5 });
    expect(first).toMatchObject({ claimed: 1, completed: 1, failed: 0 });
    const taskBeforeDependency = await pool.query(
      `SELECT id FROM work_tasks WHERE id = $1`,
      [`workflow-task:${taskStepId}`]
    );
    expect(taskBeforeDependency.rows).toHaveLength(0);

    const second = await runWorkflowWorkerTick(pool, handlers, { workerId: 'worker-test-a', batchSize: 5 });
    expect(second).toMatchObject({ claimed: 1, completed: 1, failed: 0 });

    const task = await pool.query(
      `SELECT contractor_id, title, status FROM work_tasks WHERE id = $1`,
      [`workflow-task:${taskStepId}`]
    );
    expect(task.rows[0]).toMatchObject({
      contractor_id: 'tenant-worker-a',
      title: taskInput.title,
      status: 'queued',
    });
    const events = await pool.query(
      `SELECT contractor_id, entity_id FROM work_events WHERE id = $1`,
      [`workflow-event:${taskStepId}`]
    );
    expect(events.rows[0]).toMatchObject({
      contractor_id: 'tenant-worker-a',
      entity_id: `workflow-task:${taskStepId}`,
    });

    const receipts = await pool.query(
      `SELECT status FROM execution_receipts
       WHERE contractor_id = 'tenant-worker-a' AND workflow_run_id = $1 ORDER BY attempt`,
      [runId]
    );
    expect(receipts.rows.map((row) => row.status)).toEqual(['completed', 'completed']);

    const completed = await pool.query(
      `SELECT status FROM workflow_runs WHERE id = $1 AND contractor_id = 'tenant-worker-a'`,
      [runId]
    );
    expect(completed.rows[0].status).toBe('completed');
  }, 30_000);

  it('moves expired running work to reconciliation without replaying it', async () => {
    const runId = randomUUID();
    const stepId = randomUUID();
    const definitionId = randomUUID();
    await pool.query(
      `INSERT INTO workflow_definitions (
        id, contractor_id, workflow_key, version, name, status,
        definition_json, definition_hash, created_by, activated_at
      ) VALUES ($1, 'tenant-worker-a', $2, 1, 'Expired lease test', 'active', '{}'::jsonb, 'test-hash', 'owner-a', NOW())`,
      [definitionId, `expired_${runId.replace(/-/g, '')}`]
    );
    await pool.query(
      `INSERT INTO workflow_runs (
        id, contractor_id, definition_id, definition_version, trigger_type,
        correlation_id, idempotency_key, status, input_json, context_json,
        created_by_type, created_by_id
      ) VALUES ($1, 'tenant-worker-a', $2, 1, 'test', $3, $4, 'running', '{}'::jsonb, '{}'::jsonb, 'system', 'test')`,
      [runId, definitionId, randomUUID(), `expired-${runId}`]
    );
    const input = {};
    await pool.query(
      `INSERT INTO workflow_steps (
        id, contractor_id, workflow_run_id, step_key, capability_id, status,
        input_json, input_hash, attempt_count, max_attempts, available_at,
        lease_owner, lease_token, lease_expires_at, started_at, depends_on_keys,
        created_at, updated_at
      ) VALUES ($1, 'tenant-worker-a', $2, 'uncertain_step', 'task.create', 'running',
        $3::jsonb, $4, 1, 3, NOW(), 'dead-worker', 'lease-token', NOW() - INTERVAL '1 minute',
        NOW() - INTERVAL '2 minutes', ARRAY[]::TEXT[], NOW(), NOW())`,
      [stepId, runId, JSON.stringify(input), hash(input)]
    );

    const result = await runWorkflowWorkerTick(pool, createDefaultWorkflowHandlers(), {
      workerId: 'worker-reconciler',
    });
    expect(result).toMatchObject({ claimed: 0, expiredLeases: 1 });

    const step = await pool.query(
      `SELECT status, lease_owner, lease_token FROM workflow_steps
       WHERE contractor_id = 'tenant-worker-a' AND id = $1`,
      [stepId]
    );
    expect(step.rows[0]).toMatchObject({
      status: 'needs_reconciliation',
      lease_owner: null,
      lease_token: null,
    });
    const receipts = await pool.query(
      `SELECT id FROM execution_receipts
       WHERE contractor_id = 'tenant-worker-a' AND workflow_step_id = $1`,
      [stepId]
    );
    expect(receipts.rows).toHaveLength(0);
  }, 30_000);
});
