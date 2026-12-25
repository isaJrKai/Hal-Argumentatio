import { describe, expect, it, vi } from 'vitest';
import { assertCanSend } from '../../src/services/communications/consentGate';

function makeDb(rows: any[]) {
  return { query: vi.fn().mockImplementation(() => Promise.resolve(rows.shift() || { rows: [], rowCount: 0 })) };
}

describe('shared communications consent gate', () => {
  it('allows a lead/channel only when enabled, opted in and not globally opted out', async () => {
    const db = makeDb([
      { rows: [{ email_enabled: true, sms_enabled: true, whatsapp_enabled: false }] },
      { rows: [], rowCount: 0 },
      { rows: [{ status: 'opted_in', opted_out_at: null }] },
    ]);
    const result = await assertCanSend(db as any, {
      contractorId: 'tenant-a', leadId: 'lead-a', channel: 'email', recipientHash: 'hash-a',
    });
    expect(result).toEqual({ allowed: true });
    expect(db.query).toHaveBeenCalledTimes(3);
  });

  it('blocks missing consent', async () => {
    const db = makeDb([
      { rows: [{ email_enabled: true, sms_enabled: true, whatsapp_enabled: false }] },
      { rows: [], rowCount: 0 },
      { rows: [], rowCount: 0 },
    ]);
    const result = await assertCanSend(db as any, {
      contractorId: 'tenant-a', leadId: 'lead-a', channel: 'sms', recipientHash: 'hash-a',
    });
    expect(result).toEqual({ allowed: false, reason: 'missing_consent' });
  });

  it('blocks a recipient opt-out even when lead consent says opted in', async () => {
    const db = makeDb([
      { rows: [{ email_enabled: true, sms_enabled: true, whatsapp_enabled: false }] },
      { rows: [{ '?column?': 1 }], rowCount: 1 },
    ]);
    const result = await assertCanSend(db as any, {
      contractorId: 'tenant-a', leadId: 'lead-a', channel: 'sms',
      recipientHash: 'hmac-hash', legacyRecipientHash: 'legacy-hash',
    });
    expect(result).toEqual({ allowed: false, reason: 'recipient_opted_out' });
  });

  it('blocks a disabled channel', async () => {
    const db = makeDb([{ rows: [{ email_enabled: true, sms_enabled: false, whatsapp_enabled: false }] }]);
    const result = await assertCanSend(db as any, {
      contractorId: 'tenant-a', leadId: 'lead-a', channel: 'sms', recipientHash: 'hash-a',
    });
    expect(result).toEqual({ allowed: false, reason: 'channel_disabled' });
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it('fails closed if lead id or recipient hash is missing', async () => {
    const db = makeDb([]);
    expect(await assertCanSend(db as any, {
      contractorId: 'tenant-a', leadId: null, channel: 'email', recipientHash: 'hash-a',
    })).toEqual({ allowed: false, reason: 'lead_required' });
    expect(await assertCanSend(db as any, {
      contractorId: 'tenant-a', leadId: 'lead-a', channel: 'email', recipientHash: null,
    })).toEqual({ allowed: false, reason: 'recipient_hash_required' });
    expect(db.query).not.toHaveBeenCalled();
  });
});
