import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, isNotNull, lt, or, sql } from 'drizzle-orm';
import { db } from '../db/index';
import { workEvents, workTasks } from '../db/schema';
import { executeMcpTool } from './mcp/dispatcher';
import { HERMES_QUEUE_TASK_TYPES, isHermesQueueTaskEligible } from '../lib/hermesQueueEligibility';

export interface HermesQueueWorkerOptions {
  workerId: string;
  pollIntervalMs?: number;
  batchSize?: number;
  signal?: AbortSignal;
}

export interface HermesQueueWorkerTick {
  discovered: number;
  completed: number;
  failed: number;
  skipped: number;
}

function boundedInteger(value: number | undefined, fallback: number, min: number, max: number): number {
  return Number.isInteger(value) ? Math.max(min, Math.min(max, value as number)) : fallback;
}

async function writeHeartbeat(
  workerId: string,
  status: 'starting' | 'healthy' | 'degraded' | 'stopping',
  details: Record<string, unknown> = {},
): Promise<void> {
  await db.execute(sql`
    INSERT INTO worker_heartbeats (worker_name, worker_id, last_seen_at, details)
    VALUES ('hermes-task-queue', ${workerId}, NOW(), ${JSON.stringify({ status, ...details })}::jsonb)
    ON CONFLICT (worker_name) DO UPDATE
      SET worker_id = EXCLUDED.worker_id,
          last_seen_at = EXCLUDED.last_seen_at,
          details = EXCLUDED.details
  `);
}

async function recordPreflightFailure(
  task: { id: string; contractorId: string; taskType: string; title: string; attemptCount: number },
  workerId: string,
  errorMessage: string,
): Promise<boolean> {
  const failedAt = new Date();
  const safeMessage = errorMessage.slice(0, 1000);
  const [updated] = await db.update(workTasks).set({
    status: 'failed',
    errorMessage: safeMessage,
    output: {
      schemaVersion: 1,
      outcome: 'failed',
      success: false,
      worker: 'hermes',
      taskId: task.id,
      taskType: task.taskType,
      attempt: task.attemptCount,
      failurePhase: 'preflight',
      completedAt: failedAt.toISOString(),
      durationMs: 0,
      error: safeMessage,
    },
    completedAt: failedAt,
    updatedAt: failedAt,
  }).where(and(
    eq(workTasks.id, task.id),
    eq(workTasks.contractorId, task.contractorId),
    eq(workTasks.assignedWorker, 'hermes'),
    eq(workTasks.status, 'queued'),
    eq(workTasks.attemptCount, task.attemptCount),
  )).returning({ id: workTasks.id });

  if (!updated) return false;

  await db.insert(workEvents).values({
    id: 'evt_' + randomUUID(),
    contractorId: task.contractorId,
    eventType: 'task.execution_failed',
    entityType: 'work_task',
    entityId: task.id,
    actorType: 'system',
    actorId: workerId,
    sourceModule: 'hermes_task_queue',
    correlationId: task.id,
    summary: `Hermes rejected the task before execution: ${task.title}.`,
    payload: { outcome: 'preflight_failed', error: safeMessage },
  }).catch((eventError) => {
    console.error('[HAL Hermes queue] Preflight failure persisted; work event append failed.', {
      taskId: task.id,
      errorName: eventError instanceof Error ? eventError.name : 'UnknownError',
    });
  });
  return true;
}

/** One bounded tick; the existing atomic Hermes claim remains the source of truth. */
export async function runHermesQueueWorkerTick(
  batchSize = 1,
  workerId = 'hermes-queue-worker',
): Promise<HermesQueueWorkerTick> {
  const limit = boundedInteger(batchSize, 1, 1, 5);
  const candidates = await db.select({
    id: workTasks.id,
    contractorId: workTasks.contractorId,
    taskType: workTasks.taskType,
    title: workTasks.title,
    status: workTasks.status,
    assignedWorker: workTasks.assignedWorker,
    requiresApproval: workTasks.requiresApproval,
    approvedAt: workTasks.approvedAt,
    attemptCount: workTasks.attemptCount,
    maxAttempts: workTasks.maxAttempts,
  }).from(workTasks).where(and(
    eq(workTasks.assignedWorker, 'hermes'),
    eq(workTasks.status, 'queued'),
    inArray(workTasks.taskType, [...HERMES_QUEUE_TASK_TYPES]),
    or(eq(workTasks.requiresApproval, false), isNotNull(workTasks.approvedAt)),
    lt(workTasks.attemptCount, workTasks.maxAttempts),
  )).orderBy(
    sql`CASE ${workTasks.priority}
      WHEN 'urgent' THEN 0
      WHEN 'high' THEN 1
      WHEN 'normal' THEN 2
      ELSE 3
    END`,
    asc(workTasks.createdAt),
  ).limit(limit);

  const tick: HermesQueueWorkerTick = {
    discovered: candidates.length,
    completed: 0,
    failed: 0,
    skipped: 0,
  };

  for (const task of candidates) {
    if (!isHermesQueueTaskEligible(task)) {
      tick.skipped += 1;
      continue;
    }

    try {
      const result = await executeMcpTool(
        'hal_execute_hermes_work_task',
        { taskId: task.id },
        task.contractorId,
        { actorType: 'system', actorId: workerId, sourceModule: 'hermes_task_queue' },
      );

      if (result?.success === true) tick.completed += 1;
      else if (result?.success === false) tick.failed += 1;
      else tick.skipped += 1;
    } catch (error) {
      const message = String(error instanceof Error ? error.message : 'Hermes task execution failed.');
      // A concurrent manual execution, cancellation, or approval change is not a
      // task failure. The atomic claim and status transition decide the winner.
      if (/claimed or changed|pending human approval|requires approval|only queued|not found in this workspace/i.test(message)) {
        tick.skipped += 1;
        continue;
      }

      const persisted = await recordPreflightFailure(task, workerId, message);
      if (persisted) tick.failed += 1;
      else tick.skipped += 1;
    }
  }

  return tick;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Continuously drains only approved, queued tasks assigned to Hermes. */
export async function startHermesQueueWorker(options: HermesQueueWorkerOptions): Promise<void> {
  const workerId = options.workerId;
  const pollIntervalMs = boundedInteger(options.pollIntervalMs, 750, 250, 30_000);
  const batchSize = boundedInteger(options.batchSize, 1, 1, 5);
  let lastTick: HermesQueueWorkerTick | null = null;
  let lastError: string | null = null;

  const heartbeatTimer = setInterval(() => {
    void writeHeartbeat(workerId, lastError ? 'degraded' : 'healthy', {
      pollIntervalMs,
      batchSize,
      lastTick,
      ...(lastError ? { lastError } : {}),
    }).catch((error) => {
      console.error('[HAL Hermes queue worker] Heartbeat write failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
    });
  }, 10_000);
  heartbeatTimer.unref?.();

  try {
    await writeHeartbeat(workerId, 'starting', {
      pollIntervalMs,
      batchSize,
      taskTypes: [...HERMES_QUEUE_TASK_TYPES],
    });
    console.info('[HAL Hermes queue worker] Started.', { workerId, pollIntervalMs, batchSize });

    while (!options.signal?.aborted) {
      try {
        lastTick = await runHermesQueueWorkerTick(batchSize, workerId);
        lastError = null;
        if (lastTick.discovered > 0) {
          console.info('[HAL Hermes queue worker] Tick complete.', lastTick);
        }
      } catch (error) {
        lastError = error instanceof Error
          ? `${error.name}: ${error.message.slice(0, 250)}`
          : 'Unknown worker failure';
        console.error('[HAL Hermes queue worker] Tick failed.', {
          errorName: error instanceof Error ? error.name : 'UnknownError',
          message: error instanceof Error ? error.message.slice(0, 300) : 'Unknown worker failure',
        });
        await writeHeartbeat(workerId, 'degraded', {
          pollIntervalMs,
          batchSize,
          lastTick,
          lastError,
        }).catch(() => undefined);
      }
      await sleep(pollIntervalMs, options.signal);
    }
  } finally {
    clearInterval(heartbeatTimer);
    await writeHeartbeat(workerId, 'stopping', { stoppedAt: new Date().toISOString() }).catch(() => undefined);
    console.info('[HAL Hermes queue worker] Stopped.', { workerId });
  }
}
