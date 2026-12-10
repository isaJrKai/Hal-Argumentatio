import type { ZodType } from 'zod';

export type TruthMode = 'measured' | 'computed' | 'drafted';
export type RiskLevel = 'read' | 'write' | 'external_effect' | 'financial' | 'regulated';
export type ToolCategory = 'web' | 'territory' | 'finance' | 'marketing' | 'content' | 'security' | 'operations';
export type ToolRunStatus = 'running' | 'succeeded' | 'awaiting_approval' | 'unavailable' | 'invalid_input' | 'denied' | 'timeout' | 'budget_exceeded' | 'failed';

export interface EvidenceRecord {
  id: string;
  workspaceId: string;
  toolRunId: string;
  source: string;
  endpoint: string;
  requestHash: string;
  responseStatus: number | null;
  responseHash: string;
  observedAt: string;
  ttlSeconds: number;
  confidence: number | null;
}

export interface Claim<T> {
  value: T;
  evidenceIds: string[];
  method?: string;
  asOf: string;
  isEstimate: boolean;
}

export interface PartialNote {
  code: string;
  message: string;
  provider?: string;
}

export type ToolResult<O> =
  | { status: 'ok'; output: O; evidence: EvidenceRecord[]; costUnits: number; partial?: PartialNote[] }
  | { status: 'unavailable'; reason: string; provider: string; retryable: boolean }
  | { status: 'invalid_input'; issues: Array<{ path: string[]; message: string; code: string }> }
  | { status: 'denied'; policy: string; reason: string }
  | { status: 'awaiting_approval'; approvalId: string; reason: string }
  | { status: 'timeout'; elapsedMs: number }
  | { status: 'budget_exceeded'; limit: number };

export type ToolExecutionResult<O> =
  | (Extract<ToolResult<O>, { status: 'ok' }> & { runId: string })
  | Exclude<ToolResult<O>, { status: 'ok' }>;

export interface ToolLimits {
  timeoutMs: number;
  maxAttempts: number;
  maxConcurrency: number;
  rateLimitPerMinute: number;
  maxCostUnits: number;
}

export interface ToolCachePolicy<I> {
  enabled: boolean;
  ttlSeconds: number;
  keyFields: Array<keyof I>;
}

export interface ToolDependency {
  provider: string;
  required: boolean;
  envVars: string[];
}

export interface ToolDefinition<I, O> {
  id: string;
  version: number;
  name: string;
  description: string;
  truthMode: TruthMode;
  capability: string;
  risk: RiskLevel;
  requiresApproval: boolean;
  category: ToolCategory;
  inputSchema: ZodType<I>;
  outputSchema: ZodType<O>;
  limits: ToolLimits;
  cache: ToolCachePolicy<I>;
  dependencies: ToolDependency[];
  run(input: I, context: ToolContext): Promise<ToolResult<O>>;
}

export interface ToolActor {
  type: 'human' | 'agent' | 'workflow';
  id: string;
  permissions: readonly string[];
}

export interface ToolCacheEntry {
  toolId: string;
  inputHash: string;
  cacheKeyHash: string;
  output: unknown;
  evidence: EvidenceRecord[];
  costUnits: number;
  runId: string;
}

export interface ToolRunRecord {
  id: string;
  cacheKeyHash?: string;
  workspaceId: string;
  toolId: string;
  toolVersion: number;
  truthMode: TruthMode;
  actorType: ToolActor['type'];
  actorId: string;
  correlationId: string;
  idempotencyKey: string;
  inputHash: string;
  status: ToolRunStatus;
  output?: unknown;
  evidenceIds: string[];
  providerStatuses: Record<string, string>;
  costUnits: number;
  startedAt: string;
  finishedAt?: string;
  durationMs?: number;
  errorClass?: string;
  errorCode?: string;
}

export interface ToolHistoryEntry {
  id: string;
  toolId: string;
  truthMode: TruthMode;
  status: ToolRunStatus;
  startedAt: string;
  durationMs: number | null;
  costUnits: number;
  evidenceIds: string[];
}

export interface ToolStore {
  listRecentRuns(workspaceId: string, limit: number): Promise<ToolHistoryEntry[]>;
  findByIdempotency(workspaceId: string, idempotencyKey: string): Promise<ToolCacheEntry | null>;
  findCached(workspaceId: string, toolId: string, inputHash: string, ttlSeconds: number): Promise<ToolCacheEntry | null>;
  countRecentRuns(workspaceId: string, toolId: string, windowSeconds: number): Promise<number>;
  startRun(record: ToolRunRecord): Promise<void>;
  persistEvidence(record: EvidenceRecord, rawResponseBody: string): Promise<void>;
  finishRun(record: ToolRunRecord): Promise<void>;
}

export interface BudgetMeter {
  reserve(workspaceId: string, toolId: string, maxCostUnits: number): Promise<string | null>;
  settle(reservationId: string, actualCostUnits: number): Promise<void>;
}

export interface GuardedFetchResult {
  status: number;
  headers: Record<string, string>;
  body: string;
  evidence: EvidenceRecord;
  evidenceRecords: EvidenceRecord[];
  redirectChain: Array<{ url: string; status: number }>;
}

export interface GuardedFetch {
  request(
    url: string,
    options?: { method?: 'GET' | 'HEAD' | 'POST'; headers?: Record<string, string>; body?: string; timeoutMs?: number; maxBytes?: number; ttlSeconds?: number; source?: string }
  ): Promise<GuardedFetchResult>;
}

export interface ToolLogger {
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

export interface ToolContext {
  readonly workspaceId: string;
  readonly actor: ToolActor;
  readonly correlationId: string;
  readonly idempotencyKey: string;
  readonly toolRunId: string;
  readonly store: ToolStore;
  readonly fetch: GuardedFetch;
  readonly budget: BudgetMeter;
  readonly logger: ToolLogger;
  readonly signal: AbortSignal;
  readonly recordEvidence: (record: EvidenceRecord, rawResponseBody: string) => Promise<void>;
}

export interface ToolPolicyDecision {
  decision: 'allow' | 'deny' | 'awaiting_approval';
  policy: string;
  reason: string;
  approvalId?: string;
}

export interface ToolPolicy {
  authorize(input: {
    workspaceId: string;
    actor: ToolActor;
    capability: string;
    risk: RiskLevel;
    requiresApproval: boolean;
  }): Promise<ToolPolicyDecision>;
}
