import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  canonicalJson,
  computeApprovalPayloadHash,
  validateApprovalForExecution,
} from '../domain/approval';
import { evaluateWorkflowCondition } from '../domain/workflowDefinition';
import type { WorkflowStepDefinition } from '../domain/workflowDefinition';
import type { WorkflowHandlerContext, WorkflowHandlerRegistry } from './handlers';

interface CandidateStep {
  id: string;
  contractor_id: string;
  workflow_run_id: string;
  step_key: string;
  capability_id: string;
  input_json: Record<string, unknown>;
  input_hash: string;
  attempt_count: number;
  max_attempts: number;
  correlation_id: string;
  depends_on_keys: string[];
  condition_json: unknown | null;
  lease_owner: string;
  lease_token: string;
  started_at: Date;
}

interface CapabilityRow {
  handler_name: string;
  requires_approval: boolean;
  idempotent: boolean;
  timeout_seconds: number;
  max_attempts: number;
}

interface ApprovalRow {
  id: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'cancelled';
  payload_hash: string;
  expires_at: Date | string;
  requested_by: string;
  decided_by: string | null;
}

export interface WorkflowWorkerResult {
  claimed: number;
  completed: number;
  failed: number;
  awaitingApproval: number;
  skipped: number;
  needsReconciliation: number;
  expiredLeases: number;
}

export interface WorkflowWorkerOptions {
  workerId?: string;
  batchSize?: number;
  leaseSeconds?: number;
  pollIntervalMs?: number;
  signal?: AbortSignal;
}

type StepStatus = 'completed' | 'failed' | 'awaiting_approval' | 'skipped' | 'needs_reconciliation';
type ReceiptStatus = 'completed' | 'failed' | 'blocked' | 'skipped' | 'needs_reconciliation';

function sha256(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex');
}

function parseCondition(value: unknown): WorkflowStepDefinition['when'] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return value as WorkflowStepDefinition['when'];
}

async function markExpiredLeases(client: PoolClient): Promise<number> {
  const expired = await client.query<{ contractor_id: string; workflow_run_id: string }>(
    `UPDATE workflow_steps
     SET status = 'needs_reconciliation',
         lease_owner = NULL,
         lease_token = NULL,
         lease_expires_at = NULL,
         error_class = 'lease_expired',
         error_code = 'EXECUTION_OUTCOME_UNKNOWN',
         safe_error_message = 'Worker lease expired before an authoritative completion receipt was recorded.',
         updated_at = NOW()
     WHERE status = 'running' AND lease_expires_at <= NOW()
     RETURNING contractor_id, workflow_run_id`
  );

  const runs = new Map<string, { contractorId: string; runId: string }>();
  for (const row of expired.rows) {
    runs.set(`${row.contractor_id}:${row.workflow_run_id}`, {
      contractorId: row.contractor_id,
      runId: row.workflow_run_id,
    });
  }
  for (const item of runs.values()) {
    await client.query(
      `UPDATE workflow_runs
       SET status = 'needs_reconciliation',
           error_code = 'STEP_LEASE_EXPIRED',
           safe_error_message = 'A step lease expired; its outcome requires operator reconciliation.',
           updated_at = NOW()
       WHERE id = $1 AND contractor_id = $2
         AND status IN ('queued', 'running', 'awaiting_approval')`,
      [item.runId, item.contractorId]
    );
    await client.query(
      `UPDATE commands SET status = 'needs_reconciliation'
       WHERE contractor_id = $1 AND workflow_run_id = $2
         AND status NOT IN ('rejected', 'cancelled')`,
      [item.contractorId, item.runId]
    );
  }
  return expired.rows.length;
}

async function failExhaustedSteps(client: PoolClient): Promise<void> {
  await client.query(
    `UPDATE workflow_steps
     SET status = 'failed',
         failed_at = COALESCE(failed_at, NOW()),
         error_class = 'attempt_limit',
         error_code = 'MAX_ATTEMPTS_EXCEEDED',
         safe_error_message = 'The step reached its configured attempt limit.',
         updated_at = NOW()
     WHERE status IN ('queued', 'pending')
       AND attempt_count >= max_attempts
       AND available_at <= NOW()`
  );
  await client.query(
    `UPDATE workflow_runs r
     SET status = 'failed',
         failed_at = COALESCE(failed_at, NOW()),
         error_code = 'STEP_ATTEMPTS_EXHAUSTED',
         safe_error_message = 'At least one workflow step exhausted its configured attempts.',
         updated_at = NOW()
     WHERE r.status IN ('queued', 'running')
       AND EXISTS (
         SELECT 1 FROM workflow_steps s
         WHERE s.contractor_id = r.contractor_id
           AND s.workflow_run_id = r.id
           AND s.status = 'failed'
       )`
  );
  await client.query(
    `UPDATE commands c SET status = 'failed'
     FROM workflow_runs r
     WHERE c.contractor_id = r.contractor_id
       AND c.workflow_run_id = r.id
       AND r.status = 'failed'
       AND c.status NOT IN ('rejected', 'cancelled')`
  );
}

async function claimDueSteps(
  pool: Pool,
  workerId: string,
  batchSize: number,
  leaseSeconds: number
): Promise<{ claimed: CandidateStep[]; expiredLeases: number }> {
  const client = await pool.connect();
  const claimed: CandidateStep[] = [];
  try {
    await client.query('BEGIN');
    const expiredLeases = await markExpiredLeases(client);
    await failExhaustedSteps(client);

    const result = await client.query<Omit<CandidateStep, 'correlation_id'>>(
      `WITH due AS (
        SELECT s.id, s.contractor_id
        FROM workflow_steps s
        JOIN workflow_runs r
          ON r.id = s.workflow_run_id AND r.contractor_id = s.contractor_id
        WHERE s.status IN ('queued', 'pending')
          AND s.available_at <= NOW()
          AND s.attempt_count < s.max_attempts
          AND r.status IN ('queued', 'running')
          AND NOT EXISTS (
            SELECT 1
            FROM unnest(s.depends_on_keys) AS dependency(step_key)
            LEFT JOIN workflow_steps d
              ON d.contractor_id = s.contractor_id
             AND d.workflow_run_id = s.workflow_run_id
             AND d.step_key = dependency.step_key
            WHERE d.id IS NULL OR d.status NOT IN ('completed', 'skipped')
          )
        ORDER BY s.available_at, s.created_at, s.id
        FOR UPDATE OF s SKIP LOCKED
        LIMIT $1
      )
      UPDATE workflow_steps s
      SET status = 'running',
          attempt_count = s.attempt_count + 1,
          lease_owner = $2,
          lease_token = gen_random_uuid()::text,
          lease_expires_at = NOW() + ($3 * INTERVAL '1 second'),
          started_at = COALESCE(s.started_at, NOW()),
          updated_at = NOW()
      FROM due
      WHERE s.id = due.id AND s.contractor_id = due.contractor_id
        AND s.status IN ('queued', 'pending')
      RETURNING s.id, s.contractor_id, s.workflow_run_id, s.step_key,
        s.capability_id, s.input_json, s.input_hash, s.attempt_count,
        s.max_attempts, s.depends_on_keys, s.condition_json,
        s.lease_owner, s.lease_token, s.started_at`,
      [batchSize, workerId, leaseSeconds]
    );

    for (const step of result.rows) {
      const run = await client.query<{ correlation_id: string }>(
        `UPDATE workflow_runs
         SET status = 'running',
             current_step_key = $3,
             started_at = COALESCE(started_at, NOW()),
             updated_at = NOW()
         WHERE id = $1 AND contractor_id = $2
           AND status IN ('queued', 'running')
         RETURNING correlation_id`,
        [step.workflow_run_id, step.contractor_id, step.step_key]
      );
      if (!run.rows[0]) {
        throw new Error('Workflow run disappeared while claiming a step.');
      }
      claimed.push({ ...step, correlation_id: run.rows[0].correlation_id });
    }

    await client.query('COMMIT');
    return { claimed, expiredLeases };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function loadCapability(pool: Pool, step: CandidateStep): Promise<CapabilityRow | null> {
  const result = await pool.query<CapabilityRow>(
    `SELECT handler_name, requires_approval, idempotent, timeout_seconds, max_attempts
     FROM capability_definitions
     WHERE capability_id = $1 AND enabled = true
       AND (contractor_id = $2 OR contractor_id IS NULL)
     ORDER BY CASE WHEN contractor_id = $2 THEN 0 ELSE 1 END, version DESC
     LIMIT 1`,
    [step.capability_id, step.contractor_id]
  );
  return result.rows[0] || null;
}

async function loadStepOutputs(pool: Pool, step: CandidateStep): Promise<Record<string, unknown>> {
  const result = await pool.query<{ step_key: string; output_json: unknown }>(
    `SELECT step_key, output_json FROM workflow_steps
     WHERE contractor_id = $1 AND workflow_run_id = $2
       AND status IN ('completed', 'skipped') AND output_json IS NOT NULL`,
    [step.contractor_id, step.workflow_run_id]
  );
  return Object.fromEntries(result.rows.map((row) => [row.step_key, row.output_json]));
}

async function loadApproval(pool: Pool, step: CandidateStep): Promise<ApprovalRow | null> {
  const result = await pool.query<ApprovalRow>(
    `SELECT id, status, payload_hash, expires_at, requested_by, decided_by
     FROM approvals
     WHERE contractor_id = $1 AND workflow_step_id = $2
     ORDER BY requested_at DESC
     LIMIT 1`,
    [step.contractor_id, step.id]
  );
  return result.rows[0] || null;
}

async function persistOutcome(
  pool: Pool,
  step: CandidateStep,
  workerId: string,
  outcome: {
    status: StepStatus;
    receiptStatus: ReceiptStatus;
    output?: Record<string, unknown>;
    evidence?: Record<string, unknown>;
    errorCode?: string;
    safeErrorMessage?: string;
    providerReference?: string;
    approvalId?: string;
  }
): Promise<boolean> {
  const client = await pool.connect();
  const finishedAt = new Date();
  const startedAt = new Date(step.started_at);
  const durationMs = Math.max(0, finishedAt.getTime() - startedAt.getTime());
  const outputHash = outcome.output === undefined ? null : sha256(outcome.output);

  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE workflow_steps
       SET status = $6,
           output_json = $7::jsonb,
           completed_at = CASE WHEN $6 IN ('completed', 'skipped') THEN $8 ELSE completed_at END,
           failed_at = CASE WHEN $6 IN ('failed', 'needs_reconciliation') THEN $8 ELSE failed_at END,
           error_class = CASE WHEN $9::text IS NULL THEN error_class
             WHEN $9::text = 'EXECUTION_FAILED' THEN 'handler_error' ELSE 'policy_or_capability' END,
           error_code = $9::text,
           safe_error_message = $10,
           lease_owner = NULL,
           lease_token = NULL,
           lease_expires_at = NULL,
           updated_at = $8
       WHERE id = $1 AND contractor_id = $2 AND status = 'running'
         AND lease_owner = $3 AND lease_token = $4 AND attempt_count = $5
       RETURNING id`,
      [
        step.id,
        step.contractor_id,
        workerId,
        step.lease_token,
        step.attempt_count,
        outcome.status,
        outcome.output === undefined ? null : JSON.stringify(outcome.output),
        finishedAt,
        outcome.errorCode || null,
        outcome.safeErrorMessage || null,
      ]
    );

    if (updated.rowCount !== 1) {
      await client.query('ROLLBACK');
      return false;
    }

    await client.query(
      `INSERT INTO execution_receipts (
        id, contractor_id, workflow_run_id, workflow_step_id, attempt,
        executor_type, executor_id, capability_id, status, input_hash,
        output_hash, provider_reference, evidence_json, started_at,
        finished_at, duration_ms
      ) VALUES (
        $1, $2, $3, $4, $5, 'system', $6, $7, $8, $9,
        $10, $11, $12::jsonb, $13, $14, $15
      )
      ON CONFLICT (contractor_id, workflow_step_id, attempt) DO NOTHING`,
      [
        `receipt:${step.id}:${step.attempt_count}`,
        step.contractor_id,
        step.workflow_run_id,
        step.id,
        step.attempt_count,
        workerId,
        step.capability_id,
        outcome.receiptStatus,
        step.input_hash,
        outputHash,
        outcome.providerReference || null,
        JSON.stringify({
          ...(outcome.evidence || {}),
          ...(outcome.approvalId ? { approvalId: outcome.approvalId } : {}),
          leaseFenced: true,
        }),
        startedAt,
        finishedAt,
        durationMs,
      ]
    );

    const counts = await client.query<{
      total: string;
      unfinished: string;
      awaiting: string;
      failed: string;
      reconciliation: string;
      cancelled: string;
    }>(
      `SELECT
         COUNT(*)::text AS total,
         COUNT(*) FILTER (WHERE status IN ('queued', 'pending', 'running'))::text AS unfinished,
         COUNT(*) FILTER (WHERE status = 'awaiting_approval')::text AS awaiting,
         COUNT(*) FILTER (WHERE status = 'failed')::text AS failed,
         COUNT(*) FILTER (WHERE status = 'needs_reconciliation')::text AS reconciliation,
         COUNT(*) FILTER (WHERE status = 'cancelled')::text AS cancelled
       FROM workflow_steps
       WHERE contractor_id = $1 AND workflow_run_id = $2`,
      [step.contractor_id, step.workflow_run_id]
    );
    const state = counts.rows[0];
    let runStatus = 'running';
    if (Number(state.reconciliation) > 0) runStatus = 'needs_reconciliation';
    else if (Number(state.failed) > 0) runStatus = 'failed';
    else if (Number(state.awaiting) > 0) runStatus = 'awaiting_approval';
    else if (Number(state.unfinished) === 0 && Number(state.total) > 0) {
      runStatus = Number(state.cancelled) === Number(state.total) ? 'cancelled' : 'completed';
    }

    await client.query(
      `UPDATE workflow_runs
       SET status = $3,
           completed_at = CASE WHEN $3 IN ('completed', 'cancelled') THEN $4 ELSE completed_at END,
           failed_at = CASE WHEN $3 IN ('failed', 'needs_reconciliation') THEN $4 ELSE failed_at END,
           updated_at = $4
       WHERE id = $1 AND contractor_id = $2`,
      [step.workflow_run_id, step.contractor_id, runStatus, finishedAt]
    );
    await client.query(
      `UPDATE commands SET status = $3
       WHERE contractor_id = $1 AND workflow_run_id = $2
         AND status NOT IN ('rejected', 'cancelled')`,
      [step.contractor_id, step.workflow_run_id, runStatus]
    );

    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function persistAndReturn(
  pool: Pool,
  step: CandidateStep,
  workerId: string,
  outcome: {
    status: StepStatus;
    receiptStatus: ReceiptStatus;
    output?: Record<string, unknown>;
    evidence?: Record<string, unknown>;
    errorCode?: string;
    safeErrorMessage?: string;
    providerReference?: string;
    approvalId?: string;
  }
): Promise<StepStatus> {
  const persisted = await persistOutcome(pool, step, workerId, outcome);
  return persisted ? outcome.status : 'needs_reconciliation';
}

async function processClaimedStep(
  pool: Pool,
  step: CandidateStep,
  workerId: string,
  handlers: WorkflowHandlerRegistry
): Promise<StepStatus> {
  if (sha256(step.input_json) !== step.input_hash) {
    return persistAndReturn(pool, step, workerId, {
      status: 'failed',
      receiptStatus: 'blocked',
      errorCode: 'INPUT_HASH_MISMATCH',
      safeErrorMessage: 'The persisted step input does not match its recorded integrity hash.',
    });
  }

  const condition = parseCondition(step.condition_json);
  if (condition) {
    const outputs = await loadStepOutputs(pool, step);
    if (!evaluateWorkflowCondition(condition, outputs)) {
      return persistAndReturn(pool, step, workerId, {
        status: 'skipped',
        receiptStatus: 'skipped',
        output: { skipped: true, reason: 'WORKFLOW_CONDITION_NOT_MET' },
        evidence: { conditionEvaluated: true },
      });
    }
  }

  const capability = await loadCapability(pool, step);
  if (!capability) {
    return persistAndReturn(pool, step, workerId, {
      status: 'failed',
      receiptStatus: 'blocked',
      errorCode: 'CAPABILITY_NOT_ENABLED',
      safeErrorMessage: 'The capability is not enabled for execution.',
    });
  }
  if (step.attempt_count > capability.max_attempts) {
    return persistAndReturn(pool, step, workerId, {
      status: 'failed',
      receiptStatus: 'blocked',
      errorCode: 'CAPABILITY_ATTEMPT_LIMIT',
      safeErrorMessage: 'The capability attempt limit is lower than this workflow step attempt.',
    });
  }

  let approvalId: string | undefined;
  if (capability.requires_approval) {
    const approval = await loadApproval(pool, step);
    const payloadHash = computeApprovalPayloadHash({
      workspaceId: step.contractor_id,
      capabilityId: step.capability_id,
      resource: { type: 'workflow_step', id: step.id },
      payload: step.input_json,
    });
    if (!approval) {
      return persistAndReturn(pool, step, workerId, {
        status: 'awaiting_approval',
        receiptStatus: 'blocked',
        errorCode: 'HUMAN_APPROVAL_REQUIRED',
        safeErrorMessage: 'A qualifying human approval is required before execution.',
      });
    }

    const validity = validateApprovalForExecution({
      status: approval.status,
      payloadHash: approval.payload_hash,
      expiresAt: approval.expires_at,
      requestedBy: approval.requested_by,
      decidedBy: approval.decided_by,
    }, payloadHash);
    if (validity.valid === false) {
      const pending = approval.status === 'pending' && new Date(approval.expires_at).getTime() > Date.now();
      return persistAndReturn(pool, step, workerId, {
        status: pending ? 'awaiting_approval' : 'failed',
        receiptStatus: 'blocked',
        errorCode: validity.reason,
        safeErrorMessage: pending
          ? 'Execution is waiting for a human approval.'
          : 'The approval is invalid, expired or does not match this exact step payload.',
        approvalId: approval.id,
      });
    }
    approvalId = approval.id;
  }

  const handler = handlers.get(capability.handler_name);
  if (!handler) {
    return persistAndReturn(pool, step, workerId, {
      status: 'failed',
      receiptStatus: 'blocked',
      errorCode: 'HANDLER_NOT_REGISTERED',
      safeErrorMessage: 'The enabled capability has no registered runtime handler.',
    });
  }

  const context: WorkflowHandlerContext = {
    contractorId: step.contractor_id,
    workerId,
    workflowRunId: step.workflow_run_id,
    workflowStepId: step.id,
    correlationId: step.correlation_id,
    attempt: step.attempt_count,
  };

  let result: Awaited<ReturnType<typeof handler>>;
  try {
    result = await handler(pool, context, step.input_json);
  } catch (error) {
    const uncertain = Boolean(
      error && typeof error === 'object' &&
      'needsReconciliation' in error &&
      (error as { needsReconciliation?: unknown }).needsReconciliation === true
    );
    return persistAndReturn(pool, step, workerId, {
      status: uncertain ? 'needs_reconciliation' : 'failed',
      receiptStatus: uncertain ? 'needs_reconciliation' : 'failed',
      errorCode: uncertain ? 'EXECUTION_OUTCOME_UNKNOWN' : 'EXECUTION_FAILED',
      safeErrorMessage: uncertain
        ? 'The handler outcome is uncertain. Automatic replay is disabled pending reconciliation.'
        : 'The handler failed. Review the execution receipt and safe error classification.',
      evidence: { errorName: error instanceof Error ? error.name : 'UnknownError' },
      approvalId,
    });
  }

  return persistAndReturn(pool, step, workerId, {
    status: 'completed',
    receiptStatus: 'completed',
    output: result.output,
    evidence: result.evidence,
    approvalId,
  });
}

export async function runWorkflowWorkerTick(
  pool: Pool,
  handlers: WorkflowHandlerRegistry,
  options: WorkflowWorkerOptions = {}
): Promise<WorkflowWorkerResult> {
  const workerId = options.workerId || `hal-worker:${process.pid}`;
  const batchSize = Math.max(1, Math.min(20, options.batchSize ?? 5));
  const leaseSeconds = Math.max(30, Math.min(900, options.leaseSeconds ?? 120));
  const claim = await claimDueSteps(pool, workerId, batchSize, leaseSeconds);

  const result: WorkflowWorkerResult = {
    claimed: claim.claimed.length,
    completed: 0,
    failed: 0,
    awaitingApproval: 0,
    skipped: 0,
    needsReconciliation: 0,
    expiredLeases: claim.expiredLeases,
  };

  for (const step of claim.claimed) {
    const status = await processClaimedStep(pool, step, workerId, handlers);
    if (status === 'completed') result.completed++;
    else if (status === 'failed') result.failed++;
    else if (status === 'awaiting_approval') result.awaitingApproval++;
    else if (status === 'skipped') result.skipped++;
    else if (status === 'needs_reconciliation') result.needsReconciliation++;
  }
  return result;
}

async function writeWorkerHeartbeat(
  pool: Pool,
  workerId: string,
  status: 'starting' | 'healthy' | 'degraded' | 'stopping',
  details: Record<string, unknown> = {}
): Promise<void> {
  await pool.query(
    `INSERT INTO worker_heartbeats (worker_name, worker_id, last_seen_at, details)
     VALUES ('workflow-orchestration', $1, NOW(), $2::jsonb)
     ON CONFLICT (worker_name) DO UPDATE
       SET worker_id = EXCLUDED.worker_id,
           last_seen_at = EXCLUDED.last_seen_at,
           details = EXCLUDED.details`,
    [workerId, JSON.stringify({ status, ...details })],
  );
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function startWorkflowWorker(
  pool: Pool,
  handlers: WorkflowHandlerRegistry,
  options: WorkflowWorkerOptions = {}
): Promise<void> {
  const pollIntervalMs = Math.max(250, Math.min(30_000, options.pollIntervalMs ?? 1_000));
  const workerId = options.workerId || `hal-worker:${process.pid}`;
  await writeWorkerHeartbeat(pool, workerId, 'starting', {
    pollIntervalMs,
    batchSize: options.batchSize ?? 5,
    externalMessaging: false,
  });

  while (!options.signal?.aborted) {
    try {
      const result = await runWorkflowWorkerTick(pool, handlers, {
        workerId,
        batchSize: options.batchSize,
        leaseSeconds: options.leaseSeconds,
      });
      await writeWorkerHeartbeat(pool, workerId, 'healthy', {
        pollIntervalMs,
        externalMessaging: false,
        lastTick: result,
      });
      if (result.claimed > 0 || result.expiredLeases > 0) {
        console.info('[HAL workflow worker] Tick complete.', result);
      }
    } catch (error) {
      await writeWorkerHeartbeat(pool, workerId, 'degraded', {
        pollIntervalMs,
        externalMessaging: false,
        lastError: error instanceof Error ? error.name : 'UnknownError',
      }).catch((heartbeatError) => {
        console.error('[HAL workflow worker] Heartbeat update failed.', {
          errorName: heartbeatError instanceof Error ? heartbeatError.name : 'UnknownError',
        });
      });
      console.error('[HAL workflow worker] Tick failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        message: error instanceof Error ? error.message.slice(0, 300) : 'Unknown worker error',
      });
    }
    await sleep(pollIntervalMs, options.signal);
  }

  await writeWorkerHeartbeat(pool, workerId, 'stopping', {
    stoppedAt: new Date().toISOString(),
    externalMessaging: false,
  }).catch(() => undefined);
}
