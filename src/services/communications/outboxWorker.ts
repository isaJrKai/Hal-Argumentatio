import type { Pool, PoolClient } from 'pg';
import { isSupportedProviderChannel } from './channels';
import { classifyProviderError, safeProviderMessage } from './providerErrors';

export interface DueCommunication {
  id: string;
  contractor_id: string;
  lead_id: string | null;
  channel: string;
  provider: string;
  recipient_encrypted: string;
  recipient_hash: string | null;
  subject_encrypted: string | null;
  body_encrypted: string;
  attempts: number;
  idempotency_key: string;
  processing_started_at?: Date | string | null;
}

export interface WorkerResult {
  claimed: number;
  submitted: number;
  retrying: number;
  deadLettered: number;
  failed: number;
  suppressed: number;
  deferred: number;
  unsupportedDue: number;
  manualReconciliation: number;
  reconciliationPending: number;
}

export type CommunicationSender = (record: DueCommunication) => Promise<{ providerMessageId: string }>;

export type EligibilityDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

export interface QuietWindowDecision {
  allowed: boolean;
  nextOpenAt?: Date;
  reason?: string;
}

export interface OutboxWorkerOptions {
  batchSize?: number;
  maxAttempts?: number;
  now?: Date;
  canSend?: (record: DueCommunication) => Promise<EligibilityDecision>;
  quietHours?: (record: DueCommunication, now: Date) => Promise<QuietWindowDecision>;
}

export async function runCommunicationsOutboxWorker(
  pool: Pick<Pool, 'connect' | 'query'>,
  send: CommunicationSender,
  options: OutboxWorkerOptions = {}
): Promise<WorkerResult> {
  const batchSize = Math.max(1, Math.min(50, options.batchSize ?? 10));
  const maxAttempts = Math.max(1, Math.min(10, options.maxAttempts ?? 5));
  const now = options.now ?? new Date();
  const client: PoolClient = await pool.connect();
  let records: DueCommunication[] = [];
  let unsupportedDue = 0;

  try {
    await client.query('BEGIN');

    // Unsupported rows must never sit in a green "queued" state indefinitely.
    // Terminally fail them and make the count visible in the worker result.
    const unsupported = await client.query(
      `WITH unsupported AS (
         SELECT id
         FROM communications_outbox
         WHERE status IN ('queued', 'retrying')
           AND (next_attempt_at IS NULL OR next_attempt_at <= $1)
           AND NOT (
             (provider = 'resend' AND channel = 'email')
             OR (provider = 'twilio' AND channel = 'sms')
           )
         ORDER BY COALESCE(next_attempt_at, created_at), created_at
         LIMIT $2
         FOR UPDATE SKIP LOCKED
       )
       UPDATE communications_outbox AS o
       SET status = 'failed',
           error_code = 'UNSUPPORTED_PROVIDER_CHANNEL',
           error_message = 'No outbound sender is registered for this provider and channel.',
           next_attempt_at = NULL,
           updated_at = $1
       FROM unsupported
       WHERE o.id = unsupported.id
       RETURNING o.id`,
      [now, batchSize]
    );
    unsupportedDue = unsupported.rows.length;

    const claimed = await client.query<DueCommunication>(
      `WITH due AS (
        SELECT id FROM communications_outbox
        WHERE status IN ('queued','retrying')
          AND (next_attempt_at IS NULL OR next_attempt_at <= $1)
          AND (
            (provider = 'resend' AND channel = 'email')
            OR (provider = 'twilio' AND channel = 'sms')
          )
        ORDER BY COALESCE(next_attempt_at, created_at), created_at
        LIMIT $2
        FOR UPDATE SKIP LOCKED
      )
      UPDATE communications_outbox AS o
      SET status = 'processing', attempts = o.attempts + 1,
          last_attempt_at = $1, processing_started_at = $1, updated_at = $1
      FROM due WHERE o.id = due.id
      RETURNING o.id, o.contractor_id, o.lead_id, o.channel, o.provider,
        o.recipient_encrypted, o.recipient_hash, o.subject_encrypted,
        o.body_encrypted, o.attempts, o.idempotency_key, o.processing_started_at`,
      [now, batchSize]
    );
    records = claimed.rows;
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  const result: WorkerResult = {
    claimed: records.length,
    submitted: 0,
    retrying: 0,
    deadLettered: 0,
    failed: unsupportedDue,
    suppressed: 0,
    deferred: 0,
    unsupportedDue,
    manualReconciliation: 0,
    reconciliationPending: 0,
  };

  for (const record of records) {
    if (!isSupportedProviderChannel(record.provider, record.channel)) {
      // Defense in depth in case the SQL allow-list and dispatcher ever drift.
      await pool.query(
        `UPDATE communications_outbox
         SET status='failed', error_code='UNSUPPORTED_PROVIDER_CHANNEL',
             error_message='No outbound sender is registered for this provider and channel.',
             updated_at=$2 WHERE id=$1 AND status='processing'`,
        [record.id, now]
      );
      result.failed++;
      result.unsupportedDue++;
      continue;
    }

    let eligibility: EligibilityDecision;
    try {
      eligibility = options.canSend
        ? await options.canSend(record)
        : { allowed: false, reason: 'consent_gate_not_configured' };
    } catch (error) {
      eligibility = { allowed: false, reason: 'consent_check_unavailable' };
      console.error('[Communications Outbox] Consent check failed closed.', {
        outboxId: record.id,
        error: error instanceof Error ? error.name : 'UnknownError',
      });
    }

    if (eligibility.allowed === false) {
      const reason = safeProviderMessage(eligibility.reason || 'send_not_permitted');
      if (/configuration_missing|configuration_not_configured/i.test(reason)) {
        await pool.query(
          `UPDATE communications_outbox
           SET status='failed', error_code='CONSENT_GATE_CONFIGURATION',
               error_message='The send eligibility gate is not configured. No provider was contacted.',
               next_attempt_at=NULL, updated_at=$2
           WHERE id=$1 AND status='processing'`,
          [record.id, now]
        );
        result.failed++;
        continue;
      }
      if (/unavailable|temporarily|database/i.test(reason)) {
        await pool.query(
          `UPDATE communications_outbox
           SET status='retrying', next_attempt_at=$2,
               error_code='CONSENT_CHECK_UNAVAILABLE',
               error_message='Consent could not be checked. Message deferred; no provider was contacted.',
               updated_at=$3
           WHERE id=$1 AND status='processing'`,
          [record.id, new Date(now.getTime() + 5 * 60_000), now]
        );
        result.deferred++;
        continue;
      }
      await pool.query(
        `UPDATE communications_outbox
         SET status='suppressed', suppressed_at=$2, suppression_reason=$3,
             error_code='CONSENT_OR_POLICY_BLOCK',
             error_message=$4, next_attempt_at=NULL, updated_at=$2
         WHERE id=$1 AND status='processing'`,
        [record.id, now, reason, 'Message was not sent because the current consent or channel policy did not permit it.']
      );
      result.suppressed++;
      continue;
    }

    let quiet: QuietWindowDecision;
    try {
      quiet = options.quietHours
        ? await options.quietHours(record, now)
        : { allowed: false, nextOpenAt: new Date(now.getTime() + 5 * 60_000), reason: 'quiet_hours_policy_not_configured' };
    } catch {
      quiet = { allowed: false, nextOpenAt: new Date(now.getTime() + 5 * 60_000), reason: 'quiet_hours_policy_unavailable' };
    }

    if (!quiet.allowed) {
      const nextAttemptAt = quiet.nextOpenAt && quiet.nextOpenAt > now
        ? quiet.nextOpenAt
        : new Date(now.getTime() + 5 * 60_000);
      await pool.query(
        `UPDATE communications_outbox
         SET status='queued', next_attempt_at=$2,
             error_code='DEFERRED_BY_QUIET_HOURS', error_message=$3,
             updated_at=$4
         WHERE id=$1 AND status='processing'`,
        [record.id, nextAttemptAt, safeProviderMessage(quiet.reason || 'quiet_hours'), now]
      );
      result.deferred++;
      continue;
    }

    let sent: { providerMessageId: string };
    try {
      sent = await send(record);
    } catch (error) {
      const classified = classifyProviderError(error);
      const exhausted = record.attempts >= maxAttempts;
      const delayBase = Math.min(3600, 30 * (2 ** Math.max(0, record.attempts - 1)));
      const jitteredDelay = Math.max(1, Math.round(delayBase * (0.8 + Math.random() * 0.4)));
      const status =
        classified.failureClass === 'temporary'
          ? (exhausted ? 'dead_letter' : 'retrying')
          : classified.failureClass === 'uncertain'
            ? 'requires_manual_reconciliation'
            : 'failed';
      const nextAttemptAt = status === 'retrying'
        ? new Date(now.getTime() + jitteredDelay * 1000)
        : null;

      await pool.query(
        `UPDATE communications_outbox
         SET status=$2, next_attempt_at=$3, error_code=$4,
             error_message=$5,
             requires_reconciliation_at=CASE WHEN $2='requires_manual_reconciliation' THEN $6 ELSE requires_reconciliation_at END,
             updated_at=$6
         WHERE id=$1 AND status='processing'`,
        [record.id, status, nextAttemptAt, classified.code, classified.safeMessage, now]
      );

      if (status === 'retrying') result.retrying++;
      else if (status === 'dead_letter') result.deadLettered++;
      else if (status === 'requires_manual_reconciliation') result.manualReconciliation++;
      else result.failed++;
      continue;
    }

    // Provider acceptance is a point of no return for automatic sending.
    // If this write fails, leave the row processing so the reconciler can
    // move it to explicit manual review. Never automatically resend it.
    try {
      const persisted = await pool.query(
        `UPDATE communications_outbox SET status='submitted', provider_message_id=$2,
          submitted_at=$3, next_attempt_at=NULL, error_code=NULL, error_message=NULL,
          updated_at=$3 WHERE id=$1 AND status='processing'`,
        [record.id, sent.providerMessageId, now]
      );
      if (persisted.rowCount === 0) {
        throw new Error('Accepted communication outbox row was not updated; reconciliation is required.');
      }
      result.submitted++;
    } catch (persistenceError) {
      result.reconciliationPending++;
      console.error('[Communications Outbox] Provider accepted a message, but submission state persistence failed; automatic resend is disabled.', {
        outboxId: record.id,
        provider: record.provider,
        channel: record.channel,
        idempotencyKey: record.idempotency_key,
        error: persistenceError instanceof Error ? persistenceError.name : 'UnknownError',
      });
    }
  }

  return result;
}
