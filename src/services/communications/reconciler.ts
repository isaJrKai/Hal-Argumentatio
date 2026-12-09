import type { Pool, PoolClient } from 'pg';

export interface ReconcileResult {
  inspected: number;
  markedManual: number;
}

export async function reconcileProcessingRows(
  pool: Pick<Pool, 'connect'>,
  options: { now?: Date; olderThanMinutes?: number; batchSize?: number } = {}
): Promise<ReconcileResult> {
  const now = options.now ?? new Date();
  const olderThanMinutes = Math.max(5, Math.min(240, options.olderThanMinutes ?? 15));
  const batchSize = Math.max(1, Math.min(200, options.batchSize ?? 50));
  const client: PoolClient = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `WITH stale AS (
         SELECT id
         FROM communications_outbox
         WHERE status = 'processing'
           AND COALESCE(processing_started_at, last_attempt_at, updated_at)
             < $1 - ($2 * INTERVAL '1 minute')
         ORDER BY COALESCE(processing_started_at, last_attempt_at, updated_at)
         LIMIT $3
         FOR UPDATE SKIP LOCKED
       )
       UPDATE communications_outbox AS o
       SET status = 'requires_manual_reconciliation',
           requires_reconciliation_at = $1,
           error_code = 'PROVIDER_OUTCOME_UNKNOWN',
           error_message = 'The provider outcome could not be confirmed automatically. Review the provider dashboard before retrying.',
           updated_at = $1
       FROM stale
       WHERE o.id = stale.id AND o.status = 'processing'
       RETURNING o.id`,
      [now, olderThanMinutes, batchSize]
    );
    await client.query('COMMIT');
    return { inspected: result.rows.length, markedManual: result.rows.length };
  } catch (error) {
    // Preserve the original database error even when rollback itself fails.
    try {
      await client.query('ROLLBACK');
    } catch {
      // The connection may already be unusable; release it in finally.
    }
    throw error;
  } finally {
    client.release();
  }
}
