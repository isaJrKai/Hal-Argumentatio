import { encrypt } from '../db/encryption';
import type { Pool } from 'pg';
import type { EvidenceRecord, ToolCacheEntry, ToolHistoryEntry, ToolRunRecord, ToolStore } from './types';

interface RunRow {
  id: string; tool_id: string; input_hash: string; cache_key_hash: string; status: string;
  output_json: unknown; evidence_ids: string[]; cost_units: string | number;
}
interface EvidenceRow {
  id: string; workspace_id: string; tool_run_id: string; source: string; endpoint: string;
  request_hash: string; response_status: number | null; response_hash: string;
  observed_at: Date | string; ttl_seconds: number; confidence: string | number | null;
}

export class PostgresToolStore implements ToolStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async listRecentRuns(workspaceId: string, limit: number): Promise<ToolHistoryEntry[]> {
    const boundedLimit = Math.max(1, Math.min(Math.floor(limit), 100));
    const result = await this.pool.query<{
      id: string; tool_id: string; truth_mode: ToolHistoryEntry['truthMode'];
      status: ToolHistoryEntry['status']; started_at: Date | string;
      duration_ms: number | null; cost_units: string | number; evidence_ids: string[];
    }>(
      `SELECT id, tool_id, truth_mode, status, started_at, duration_ms, cost_units, evidence_ids
       FROM tool_runs WHERE workspace_id = $1
       ORDER BY started_at DESC LIMIT $2`,
      [workspaceId, boundedLimit],
    );
    return result.rows.map((row) => ({
      id: row.id,
      toolId: row.tool_id,
      truthMode: row.truth_mode,
      status: row.status,
      startedAt: new Date(row.started_at).toISOString(),
      durationMs: row.duration_ms,
      costUnits: Number(row.cost_units),
      evidenceIds: row.evidence_ids,
    }));
  }

  async findByIdempotency(workspaceId: string, idempotencyKey: string): Promise<ToolCacheEntry | null> {
    const result = await this.pool.query<RunRow>(
      `SELECT id, tool_id, input_hash, cache_key_hash, status, output_json, evidence_ids, cost_units
       FROM tool_runs WHERE workspace_id = $1 AND idempotency_key = $2 LIMIT 1`,
      [workspaceId, idempotencyKey],
    );
    const row = result.rows[0];
    if (!row) return null;
    if (row.status === 'running') throw new Error('IDEMPOTENCY_KEY_IN_PROGRESS');
    if (row.status !== 'succeeded') return null;
    return this.toCacheEntry(workspaceId, row);
  }

  async findCached(workspaceId: string, toolId: string, inputHash: string, ttlSeconds: number): Promise<ToolCacheEntry | null> {
    const result = await this.pool.query<RunRow>(
      `SELECT id, tool_id, input_hash, cache_key_hash, status, output_json, evidence_ids, cost_units
       FROM tool_runs
       WHERE workspace_id = $1 AND tool_id = $2 AND cache_key_hash = $3 AND status = 'succeeded'
         AND started_at >= NOW() - ($4::integer * INTERVAL '1 second')
       ORDER BY started_at DESC LIMIT 1`,
      [workspaceId, toolId, inputHash, ttlSeconds],
    );
    const row = result.rows[0];
    return row ? this.toCacheEntry(workspaceId, row) : null;
  }

  async countRecentRuns(workspaceId: string, toolId: string, windowSeconds: number): Promise<number> {
    const result = await this.pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM tool_runs
       WHERE workspace_id = $1 AND tool_id = $2
         AND started_at >= NOW() - ($3::integer * INTERVAL '1 second')`,
      [workspaceId, toolId, windowSeconds],
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  async startRun(record: ToolRunRecord): Promise<void> {
    const inserted = await this.pool.query(
      `INSERT INTO tool_runs (
        id, workspace_id, tool_id, tool_version, truth_mode, actor_type, actor_id,
        correlation_id, idempotency_key, input_hash, cache_key_hash, status, output_json,
        evidence_ids, provider_statuses, cost_units, started_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'running',NULL,'{}','{}'::jsonb,0,$12)
      ON CONFLICT (workspace_id, idempotency_key) DO NOTHING RETURNING id`,
      [record.id,record.workspaceId,record.toolId,record.toolVersion,record.truthMode,
        record.actorType,record.actorId,record.correlationId,record.idempotencyKey,record.inputHash,record.cacheKeyHash ?? record.inputHash,record.startedAt],
    );
    if (inserted.rowCount !== 1) throw new Error('IDEMPOTENCY_KEY_ALREADY_USED');
  }

  async persistEvidence(record: EvidenceRecord, rawResponseBody: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO tool_evidence (
        id, workspace_id, tool_run_id, source, endpoint, request_hash, response_status,
        response_hash, response_body_encrypted, observed_at, ttl_seconds, confidence
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [record.id,record.workspaceId,record.toolRunId,record.source,record.endpoint,record.requestHash,
        record.responseStatus,record.responseHash,encrypt(rawResponseBody),record.observedAt,record.ttlSeconds,record.confidence],
    );
  }

  async finishRun(record: ToolRunRecord): Promise<void> {
    const updated = await this.pool.query(
      `UPDATE tool_runs SET status = $3, output_json = $4::jsonb, evidence_ids = $5::text[],
        provider_statuses = $6::jsonb, cost_units = $7, finished_at = $8, duration_ms = $9,
        error_class = $10, error_code = $11
       WHERE id = $1 AND workspace_id = $2 AND status = 'running' RETURNING id`,
      [record.id,record.workspaceId,record.status,
        record.output === undefined ? null : JSON.stringify(record.output),
        record.evidenceIds,JSON.stringify(record.providerStatuses),record.costUnits,
        record.finishedAt,record.durationMs,record.errorClass ?? null,record.errorCode ?? null],
    );
    if (updated.rowCount !== 1) throw new Error('TOOL_RUN_RECEIPT_NOT_FOUND_OR_ALREADY_FINAL');
  }

  private async toCacheEntry(workspaceId: string, row: RunRow): Promise<ToolCacheEntry> {
    const result = await this.pool.query<EvidenceRow>(
      `SELECT id, workspace_id, tool_run_id, source, endpoint, request_hash, response_status,
        response_hash, observed_at, ttl_seconds, confidence
       FROM tool_evidence WHERE workspace_id = $1 AND tool_run_id = $2 ORDER BY observed_at ASC`,
      [workspaceId,row.id],
    );
    const evidence: EvidenceRecord[] = result.rows.map((item) => ({
      id:item.id, workspaceId:item.workspace_id, toolRunId:item.tool_run_id, source:item.source,
      endpoint:item.endpoint, requestHash:item.request_hash, responseStatus:item.response_status,
      responseHash:item.response_hash, observedAt:new Date(item.observed_at).toISOString(),
      ttlSeconds:item.ttl_seconds, confidence:item.confidence === null ? null : Number(item.confidence),
    }));
    return { toolId:row.tool_id,inputHash:row.input_hash,cacheKeyHash:row.cache_key_hash,output:row.output_json,evidence,
      costUnits:Number(row.cost_units),runId:row.id };
  }
}
