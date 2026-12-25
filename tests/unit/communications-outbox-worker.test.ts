import { describe, expect, it, vi } from 'vitest';
import { runCommunicationsOutboxWorker } from '../../src/services/communications/outboxWorker';

const allowSend = {
  canSend: async () => ({ allowed: true as const }),
  quietHours: async () => ({ allowed: true }),
};

function makePool(record: Record<string, unknown> | null, opts: { unsupported?: number; persistError?: Error } = {}) {
  const client = {
    query: vi.fn()
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: Array.from({ length: opts.unsupported || 0 }, (_, i) => ({ id: 'unsupported-' + i })) })
      .mockResolvedValueOnce({ rows: record ? [record] : [] }) // claim
      .mockResolvedValue({ rows: [] }),
    release: vi.fn(),
  };
  const pool = {
    connect: vi.fn().mockResolvedValue(client),
    query: opts.persistError
      ? vi.fn().mockRejectedValueOnce(opts.persistError)
      : vi.fn().mockResolvedValue({ rows: [], rowCount: 1 }),
  };
  return { pool, client };
}

const baseRecord = {
  id: 'outbox-1',
  contractor_id: 'tenant-a',
  lead_id: 'lead-1',
  channel: 'email',
  provider: 'resend',
  recipient_encrypted: 'enc-to',
  recipient_hash: 'recipient-hash',
  subject_encrypted: 'enc-subject',
  body_encrypted: 'enc-body',
  attempts: 1,
  idempotency_key: 'idem-1',
};

describe('communications outbox worker', () => {
  it('claims supported work with SKIP LOCKED and records provider submission', async () => {
    const { pool, client } = makePool(baseRecord);
    const send = vi.fn().mockResolvedValue({ providerMessageId: 're_123' });

    const result = await runCommunicationsOutboxWorker(pool as any, send, {
      ...allowSend,
      now: new Date('2026-01-01T00:00:00Z'),
    });

    expect(result).toEqual({
      claimed: 1, submitted: 1, retrying: 0, deadLettered: 0, failed: 0,
      suppressed: 0, deferred: 0, unsupportedDue: 0, manualReconciliation: 0, reconciliationPending: 0,
    });
    expect(client.query.mock.calls[2][0]).toContain('FOR UPDATE SKIP LOCKED');
    expect(client.query.mock.calls[2][0]).toContain("status IN ('queued','retrying')");
    expect(client.query.mock.calls[2][0]).toContain("provider = 'resend' AND channel = 'email'");
    expect(client.query.mock.calls[2][0]).not.toContain("OR (status = 'processing'");
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ contractor_id: 'tenant-a' }));
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("status='submitted'"), ['outbox-1', 're_123', expect.any(Date)]);
    expect(client.release).toHaveBeenCalled();
  });

  it('supports the Twilio SMS provider/channel pair', async () => {
    const sms = { ...baseRecord, id: 'sms-1', channel: 'sms', provider: 'twilio', idempotency_key: 'sms-1' };
    const { pool } = makePool(sms);
    const send = vi.fn().mockResolvedValue({ providerMessageId: 'SM123' });
    const result = await runCommunicationsOutboxWorker(pool as any, send, allowSend);
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.submitted).toBe(1);
  });

  it('suppresses a row when the shared consent gate does not allow sending', async () => {
    const { pool } = makePool(baseRecord);
    const result = await runCommunicationsOutboxWorker(pool as any, vi.fn(), {
      ...allowSend,
      canSend: async () => ({ allowed: false as const, reason: 'missing_consent' }),
    });
    expect(result.suppressed).toBe(1);
    expect(result.submitted).toBe(0);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining("status='suppressed'"),
      ['outbox-1', expect.any(Date), 'missing_consent', expect.any(String)]
    );
  });

  it('defers a row until its next permitted sending window', async () => {
    const { pool } = makePool(baseRecord);
    const nextOpenAt = new Date('2026-01-01T08:00:00Z');
    const result = await runCommunicationsOutboxWorker(pool as any, vi.fn(), {
      ...allowSend,
      now: new Date('2026-01-01T07:00:00Z'),
      quietHours: async () => ({ allowed: false, nextOpenAt, reason: 'quiet_hours' }),
    });
    expect(result.deferred).toBe(1);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining("status='queued'"),
      ['outbox-1', nextOpenAt, 'quiet_hours', expect.any(Date)]
    );
  });

  it('does not retry a communication after provider acceptance when persistence fails', async () => {
    const { pool } = makePool({ ...baseRecord, id: 'accepted-1' }, { persistError: new Error('database unavailable') });
    const send = vi.fn().mockResolvedValue({ providerMessageId: 're_accepted' });
    const result = await runCommunicationsOutboxWorker(pool as any, send, allowSend);
    expect(send).toHaveBeenCalledTimes(1);
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(pool.query.mock.calls[0][0]).toContain("status='submitted'");
    expect(result).toMatchObject({ submitted: 0, retrying: 0, reconciliationPending: 1 });
  });

  it('retries a temporary provider failure and dead-letters after exhaustion', async () => {
    const transient = new Error('Provider rejected request (HTTP 503).');
    const first = makePool({ ...baseRecord, id: 'retry-1', attempts: 1 });
    const retryResult = await runCommunicationsOutboxWorker(first.pool as any, vi.fn().mockRejectedValue(transient), allowSend);
    expect(retryResult.retrying).toBe(1);
    expect(first.pool.query).toHaveBeenCalledWith(
      expect.stringContaining('status=$2'),
      expect.arrayContaining(['retry-1', 'retrying'])
    );

    const exhausted = makePool({ ...baseRecord, id: 'retry-2', attempts: 5 });
    const deadResult = await runCommunicationsOutboxWorker(exhausted.pool as any, vi.fn().mockRejectedValue(transient), allowSend);
    expect(deadResult.deadLettered).toBe(1);
    expect(exhausted.pool.query).toHaveBeenCalledWith(
      expect.stringContaining('status=$2'),
      expect.arrayContaining(['retry-2', 'dead_letter'])
    );
  });

  it('fails permanent provider configuration errors without retrying', async () => {
    const { pool } = makePool({ ...baseRecord, id: 'configuration-1' });
    const error = new Error('missing sender configuration');
    error.name = 'EmailProviderConfigurationError';
    const result = await runCommunicationsOutboxWorker(pool as any, vi.fn().mockRejectedValue(error), allowSend);
    expect(result.failed).toBe(1);
    expect(result.retrying).toBe(0);
  });

  it('moves ambiguous provider outcomes to manual reconciliation instead of retrying', async () => {
    const { pool } = makePool({ ...baseRecord, id: 'unknown-1' });
    const result = await runCommunicationsOutboxWorker(
      pool as any,
      vi.fn().mockRejectedValue(new Error('Connection closed after request submission')),
      allowSend
    );
    expect(result.manualReconciliation).toBe(1);
    expect(result.retrying).toBe(0);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('status=$2'),
      expect.arrayContaining(['unknown-1', 'requires_manual_reconciliation'])
    );
  });

  it('reports due rows for which no sender exists', async () => {
    const { pool } = makePool(null, { unsupported: 2 });
    const result = await runCommunicationsOutboxWorker(pool as any, vi.fn(), allowSend);
    expect(result.unsupportedDue).toBe(2);
    expect(result.claimed).toBe(0);
  });

  it('fails closed when the shared consent gate is not supplied', async () => {
    const { pool } = makePool(baseRecord);
    const result = await runCommunicationsOutboxWorker(pool as any, vi.fn());
    expect(result.suppressed).toBe(1);
    expect(result.claimed).toBe(1);
  });

  it('fails an unconfigured hash/consent gate without mislabelling it as recipient opt-out', async () => {
    const { pool } = makePool(baseRecord);
    const result = await runCommunicationsOutboxWorker(pool as any, vi.fn(), {
      ...allowSend,
      canSend: async () => ({ allowed: false as const, reason: 'recipient_hash_configuration_missing' }),
    });
    expect(result.failed).toBe(1);
    expect(result.suppressed).toBe(0);
  });
});
