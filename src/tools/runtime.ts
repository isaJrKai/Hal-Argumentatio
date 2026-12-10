import { createHash, randomUUID } from 'node:crypto';
import type {
  BudgetMeter,
  EvidenceRecord,
  ToolActor,
  ToolCacheEntry,
  ToolContext,
  ToolDefinition,
  ToolLogger,
  ToolPolicy,
  ToolResult,
  ToolExecutionResult,
  ToolRunRecord,
  ToolStore,
  GuardedFetch,
} from './types';

export interface ToolRuntimeDependencies {
  store: ToolStore;
  budget: BudgetMeter;
  policy: ToolPolicy;
  logger: ToolLogger;
  createFetch(input: {
    workspaceId: string;
    toolRunId: string;
    signal: AbortSignal;
    recordEvidence(record: EvidenceRecord, rawResponseBody: string): Promise<void>;
    maxEvidenceRecords: number;
  }): GuardedFetch;
  emit?(event: 'tool.run_completed' | 'tool.run_failed', payload: Record<string, unknown>): Promise<void> | void;
  signal?: AbortSignal;
  now?: () => Date;
}

export interface ToolRunIdentity {
  workspaceId: string;
  actor: ToolActor;
  correlationId: string;
  idempotencyKey: string;
}

class ToolTimeoutError extends Error {
  constructor() {
    super('Tool execution exceeded its configured timeout.');
    this.name = 'ToolTimeoutError';
  }
}

const activeRuns = new Map<string, number>();
const queues = new Map<string, Array<() => void>>();

function acquireConcurrencySlot(
  workspaceToolKey: string,
  limit: number,
  signal: AbortSignal,
): Promise<() => void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new ToolTimeoutError());
      return;
    }
    const active = activeRuns.get(workspaceToolKey) ?? 0;
    if (active < limit) {
      activeRuns.set(workspaceToolKey, active + 1);
      resolve(() => releaseConcurrencySlot(workspaceToolKey));
      return;
    }
    const queue = queues.get(workspaceToolKey) ?? [];
    const start = () => {
      signal.removeEventListener('abort', abort);
      activeRuns.set(workspaceToolKey, (activeRuns.get(workspaceToolKey) ?? 0) + 1);
      resolve(() => releaseConcurrencySlot(workspaceToolKey));
    };
    const abort = () => {
      const position = queue.indexOf(start);
      if (position >= 0) queue.splice(position, 1);
      signal.removeEventListener('abort', abort);
      reject(new ToolTimeoutError());
    };
    queue.push(start);
    queues.set(workspaceToolKey, queue);
    signal.addEventListener('abort', abort, { once: true });
  });
}

function releaseConcurrencySlot(workspaceToolKey: string): void {
  const active = activeRuns.get(workspaceToolKey) ?? 0;
  if (active > 1) activeRuns.set(workspaceToolKey, active - 1);
  else activeRuns.delete(workspaceToolKey);
  const queue = queues.get(workspaceToolKey);
  const next = queue?.shift();
  if (next) next();
  if (queue && queue.length === 0) queues.delete(workspaceToolKey);
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, nested]) => `${JSON.stringify(key)}:${canonicalJson(nested)}`);
  return `{${entries.join(',')}}`;
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function collectClaims(value: unknown, found: Array<Record<string, unknown>> = []): Array<Record<string, unknown>> {
  if (Array.isArray(value)) {
    value.forEach((item) => collectClaims(item, found));
    return found;
  }
  if (!value || typeof value !== 'object') return found;
  const record = value as Record<string, unknown>;
  if (
    Object.prototype.hasOwnProperty.call(record, 'value') &&
    Array.isArray(record.evidenceIds) &&
    typeof record.asOf === 'string' &&
    typeof record.isEstimate === 'boolean'
  ) {
    found.push(record);
  }
  Object.values(record).forEach((nested) => collectClaims(nested, found));
  return found;
}

function validateTruthMode(
  truthMode: ToolDefinition<unknown, unknown>['truthMode'],
  output: unknown,
  evidence: EvidenceRecord[],
): string | null {
  const claims = collectClaims(output);
  const evidenceIds = new Set(evidence.map((item) => item.id));
  if (truthMode === 'measured') {
    if (claims.length === 0) return 'Measured tools must return at least one structured Claim.';
    for (const claim of claims) {
      const ids = claim.evidenceIds as unknown[];
      if (claim.value === null) {
        if (ids.some((id) => typeof id !== 'string' || !evidenceIds.has(id))) {
          return 'A null measured Claim references unpersisted evidence.';
        }
        continue;
      }
      if (ids.length === 0 || ids.some((id) => typeof id !== 'string' || !evidenceIds.has(id))) {
        return 'A measured Claim references missing or unpersisted evidence.';
      }
    }
  }
  if (truthMode === 'computed') {
    for (const claim of claims) {
      if (typeof claim.method !== 'string' || claim.method.trim().length === 0) {
        return 'Every computed Claim must include the formula or method.';
      }
    }
  }
  if (truthMode === 'drafted') {
    for (const claim of claims) {
      if (typeof claim.value === 'number') return 'Drafted tools may not emit numeric Claims.';
    }
  }
  return null;
}

function emptyRecord(input: {
  id: string;
  identity: ToolRunIdentity;
  tool: ToolDefinition<unknown, unknown>;
  inputHash: string;
  startedAt: Date;
}): ToolRunRecord {
  return {
    id: input.id,
    workspaceId: input.identity.workspaceId,
    toolId: input.tool.id,
    toolVersion: input.tool.version,
    truthMode: input.tool.truthMode,
    actorType: input.identity.actor.type,
    actorId: input.identity.actor.id,
    correlationId: input.identity.correlationId,
    idempotencyKey: input.identity.idempotencyKey,
    inputHash: input.inputHash,
    cacheKeyHash: input.inputHash,
    status: 'running',
    evidenceIds: [],
    providerStatuses: {},
    costUnits: 0,
    startedAt: input.startedAt.toISOString(),
  };
}

async function finish(
  dependencies: ToolRuntimeDependencies,
  record: ToolRunRecord,
  status: ToolRunRecord['status'],
  now: () => Date,
  started: number,
  details: {
    output?: unknown;
    evidence?: EvidenceRecord[];
    costUnits?: number;
    error?: unknown;
    providerStatuses?: Record<string, string>;
  } = {},
): Promise<void> {
  const finishedAt = now();
  const error = details.error;
  const finalRecord: ToolRunRecord = {
    ...record,
    status,
    ...(details.output !== undefined ? { output: details.output } : {}),
    evidenceIds: details.evidence?.map((item) => item.id) ?? record.evidenceIds,
    costUnits: details.costUnits ?? record.costUnits,
    finishedAt: finishedAt.toISOString(),
    durationMs: Math.max(0, finishedAt.getTime() - started),
    ...(error instanceof Error
      ? { errorClass: error.name, errorCode: 'TOOL_EXECUTION_FAILED' }
      : {}),
  };
  await dependencies.store.finishRun(finalRecord);
  const event = status === 'succeeded' ? 'tool.run_completed' : 'tool.run_failed';
  try {
    await dependencies.emit?.(event, {
    workspaceId: record.workspaceId,
    toolId: record.toolId,
    toolRunId: record.id,
    status,
    durationMs: finalRecord.durationMs,
    costUnits: finalRecord.costUnits,
    });
  } catch (emitError) {
    dependencies.logger.error('Tool run event emission failed after the receipt was finalized.', {
      toolId: record.toolId,
      toolRunId: record.id,
      error: emitError instanceof Error ? emitError.message : 'unknown',
    });
  }
}

function unavailable(provider: string, reason: string, retryable: boolean): Extract<ToolResult<never>, { status: 'unavailable' }> {
  return { status: 'unavailable', provider, reason, retryable };
}

/**
 * Governed tool execution. Workspace identity and actor permissions are supplied
 * by the authenticated server boundary; tool inputs cannot override them.
 */
export async function runTool<I, O>(
  tool: ToolDefinition<I, O>,
  rawInput: unknown,
  identity: ToolRunIdentity,
  dependencies: ToolRuntimeDependencies,
): Promise<ToolExecutionResult<O>> {
  const now = dependencies.now ?? (() => new Date());
  const startedAt = now();
  const started = startedAt.getTime();
  const toolRunId = randomUUID();
  const inputHash = sha256(canonicalJson(rawInput));
  const baseRecord = emptyRecord({
    id: toolRunId,
    identity,
    tool: tool as ToolDefinition<unknown, unknown>,
    inputHash,
    startedAt,
  });

  const parsed = tool.inputSchema.safeParse(rawInput);
  if (!parsed.success) {
    const result: ToolExecutionResult<O> = {
      status: 'invalid_input',
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String),
        message: issue.message,
        code: issue.code,
      })),
    };
    await dependencies.store.startRun(baseRecord);
    await finish(dependencies, baseRecord, 'invalid_input', now, started, { output: result });
    return result;
  }

  const policy = await dependencies.policy.authorize({
    workspaceId: identity.workspaceId,
    actor: identity.actor,
    capability: tool.capability,
    risk: tool.risk,
    requiresApproval: tool.requiresApproval,
  });
  if (policy.decision !== 'allow') {
    const result: ToolExecutionResult<O> = policy.decision === 'awaiting_approval'
      ? { status: 'awaiting_approval', approvalId: policy.approvalId ?? '', reason: policy.reason }
      : { status: 'denied', policy: policy.policy, reason: policy.reason };
    await dependencies.store.startRun(baseRecord);
    await finish(dependencies, baseRecord, policy.decision === 'awaiting_approval' ? 'awaiting_approval' : 'denied', now, started, { output: result });
    return result;
  }

  const missing = tool.dependencies.find((dependency) =>
    dependency.required && dependency.envVars.every((variable) => !process.env[variable]?.trim())
  );
  if (missing) {
    const result = unavailable(missing.provider, `Required configuration is missing: ${missing.envVars.join(', ')}.`, false);
    await dependencies.store.startRun(baseRecord);
    await finish(dependencies, baseRecord, 'unavailable', now, started, { output: result });
    return result;
  }

  const previous = await dependencies.store.findByIdempotency(identity.workspaceId, identity.idempotencyKey);
  if (previous) {
    if (previous.toolId !== tool.id || previous.inputHash !== inputHash) {
      return unavailable('idempotency store', 'This idempotency key is already bound to different input.', false);
    }
    const validated = tool.outputSchema.safeParse(previous.output);
    if (!validated.success) {
      return unavailable('tool cache', 'The idempotency key is already bound to a different or invalid result.', false);
    }
    return {
      status: 'ok',
      runId: previous.runId,
      output: validated.data,
      evidence: previous.evidence,
      costUnits: previous.costUnits,
      partial: [{ code: 'IDEMPOTENT_REPLAY', message: `Reused completed run ${previous.runId}; no provider call was made.` }],
    };
  }

  const cacheInput = Object.fromEntries(
    tool.cache.keyFields.map((key) => [String(key), parsed.data[key]])
  );
  const cacheHash = sha256(canonicalJson(cacheInput));
  baseRecord.cacheKeyHash = cacheHash;
  if (tool.cache.enabled) {
    const cached = await dependencies.store.findCached(
      identity.workspaceId,
      tool.id,
      cacheHash,
      tool.cache.ttlSeconds,
    );
    if (cached) {
      const validated = tool.outputSchema.safeParse(cached.output);
      if (validated.success) {
        await dependencies.store.startRun(baseRecord);
        await finish(dependencies, baseRecord, 'succeeded', now, started, {
          output: validated.data,
          evidence: cached.evidence,
          costUnits: 0,
        });
        return {
          status: 'ok',
          runId: baseRecord.id,
          output: validated.data,
          evidence: cached.evidence,
          costUnits: 0,
          partial: [{ code: 'CACHE_HIT', message: `Reused evidence from run ${cached.runId}.` }],
        };
      }
    }
  }

  const recentRuns = await dependencies.store.countRecentRuns(
    identity.workspaceId,
    tool.id,
    60,
  );
  if (recentRuns >= tool.limits.rateLimitPerMinute) {
    const result = unavailable('HAL tool runtime', 'The workspace rate limit has been reached.', true);
    await dependencies.store.startRun(baseRecord);
    await finish(dependencies, baseRecord, 'unavailable', now, started, { output: result });
    return result;
  }

  const reservationId = await dependencies.budget.reserve(
    identity.workspaceId,
    tool.id,
    tool.limits.maxCostUnits,
  );
  if (!reservationId) {
    const result: ToolResult<O> = { status: 'budget_exceeded', limit: tool.limits.maxCostUnits };
    await dependencies.store.startRun(baseRecord);
    await finish(dependencies, baseRecord, 'budget_exceeded', now, started, { output: result });
    return result;
  }

  const controller = new AbortController();
  const signal = dependencies.signal
    ? AbortSignal.any([controller.signal, dependencies.signal])
    : controller.signal;
  const timer = setTimeout(() => controller.abort(new ToolTimeoutError()), tool.limits.timeoutMs);
  const workspaceToolKey = `${identity.workspaceId}:${tool.id}`;
  let release = () => undefined;
  const evidence: EvidenceRecord[] = [];
  let costUnits = 0;

  const recordEvidence = async (record: EvidenceRecord, rawBody: string) => {
    if (record.workspaceId !== identity.workspaceId || record.toolRunId !== toolRunId) {
      throw new Error('Evidence workspace/run identity does not match the authenticated runtime context.');
    }
    if (!record.id || !record.responseHash || sha256(rawBody) !== record.responseHash) {
      throw new Error('Evidence response hash verification failed.');
    }
    await dependencies.store.persistEvidence(record, rawBody);
    evidence.push(record);
  };
  const fetch = dependencies.createFetch({
    workspaceId: identity.workspaceId,
    toolRunId,
    signal,
    recordEvidence,
    maxEvidenceRecords: tool.limits.maxCostUnits,
  });
  const context: ToolContext = {
    workspaceId: identity.workspaceId,
    actor: identity.actor,
    correlationId: identity.correlationId,
    idempotencyKey: identity.idempotencyKey,
    toolRunId,
    store: dependencies.store,
    fetch,
    budget: dependencies.budget,
    logger: dependencies.logger,
    signal,
    recordEvidence,
  };

  try {
    release = await acquireConcurrencySlot(workspaceToolKey, tool.limits.maxConcurrency, signal);
    await dependencies.store.startRun(baseRecord);
    let result: ToolResult<O> | null = null;
    let attempt = 0;
    while (attempt < Math.max(1, tool.limits.maxAttempts)) {
      attempt += 1;
      try {
        const pending = tool.run(parsed.data, context);
        result = await Promise.race([
          pending,
          new Promise<never>((_resolve, reject) => {
            if (signal.aborted) reject(new ToolTimeoutError());
            else signal.addEventListener('abort', () => reject(new ToolTimeoutError()), { once: true });
          }),
        ]);
      } catch (error) {
        if (signal.aborted) throw new ToolTimeoutError();
        throw error;
      }
      if (
        result.status === 'unavailable' &&
        result.retryable &&
        tool.risk === 'read' &&
        attempt < tool.limits.maxAttempts
      ) continue;
      break;
    }

    if (!result) throw new Error('Tool did not return a result.');
    if (result.status !== 'ok') {
      const status = result.status === 'awaiting_approval'
        ? 'awaiting_approval'
        : result.status;
      await finish(dependencies, baseRecord, status, now, started, {
        evidence,
        costUnits: result.status === 'budget_exceeded' ? 0 : costUnits,
        output: result,
      });
      return result;
    }

    const parsedOutput = tool.outputSchema.safeParse(result.output);
    if (!parsedOutput.success) {
      throw new Error('Tool output did not match its declared output schema.');
    }
    const truthProblem = validateTruthMode(
      tool.truthMode,
      parsedOutput.data,
      evidence,
    );
    if (truthProblem) throw new Error(truthProblem);
    costUnits = result.costUnits;
    if (!Number.isFinite(costUnits) || costUnits < 0 || costUnits > tool.limits.maxCostUnits) {
      const exceeded: ToolExecutionResult<O> = { status: 'budget_exceeded', limit: tool.limits.maxCostUnits };
      costUnits = tool.limits.maxCostUnits;
      await finish(dependencies, baseRecord, 'budget_exceeded', now, started, {
        evidence,
        costUnits,
        output: exceeded,
      });
      return exceeded;
    }

    await finish(dependencies, baseRecord, 'succeeded', now, started, {
      output: parsedOutput.data,
      evidence,
      costUnits,
      providerStatuses: Object.fromEntries(evidence.map((item) => [item.source, String(item.responseStatus ?? 'unknown')])),
    });
    return { status: 'ok', runId: toolRunId, output: parsedOutput.data, evidence, costUnits, partial: result.partial };
  } catch (error) {
    const timedOut = error instanceof ToolTimeoutError || signal.aborted;
    const failed: ToolExecutionResult<O> = timedOut
      ? { status: 'timeout', elapsedMs: Math.max(0, now().getTime() - started) }
      : unavailable('tool runtime', error instanceof Error ? error.message : 'Tool execution failed.', false);
    await finish(dependencies, baseRecord, timedOut ? 'timeout' : 'failed', now, started, {
      evidence,
      costUnits,
      providerStatuses: Object.fromEntries(evidence.map((item) => [item.source, String(item.responseStatus ?? 'unknown')])),
      error,
      output: failed,
    });
    return failed;
  } finally {
    clearTimeout(timer);
    release();
    if (reservationId) await dependencies.budget.settle(reservationId, costUnits).catch((error) => {
      dependencies.logger.error('Failed to settle tool budget reservation.', {
        workspaceId: identity.workspaceId, toolId: tool.id,
        error: error instanceof Error ? error.message : 'unknown',
      });
    });
  }
}

export function sha256Value(value: unknown): string {
  return sha256(canonicalJson(value));
}

export type ToolRuntimeActor = ToolActor;
export type ToolRuntimeCache = ToolCacheEntry;
export type ToolRuntimeLogger = ToolLogger;
