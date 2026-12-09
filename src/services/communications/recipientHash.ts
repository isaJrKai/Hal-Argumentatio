import crypto from 'node:crypto';
import type { CommunicationChannel } from './channels';

export class RecipientHashConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecipientHashConfigurationError';
  }
}

export function normalizeRecipient(channel: CommunicationChannel, recipient: string): string {
  const value = String(recipient || '').trim();
  if (channel === 'email') {
    const normalized = value.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new Error('A valid email recipient is required.');
    }
    return normalized;
  }

  const normalized = value.replace(/[^+\d]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new Error('Phone recipients must use E.164 format.');
  }
  return normalized;
}

/**
 * Uses a dedicated HMAC secret where configured. The existing 256-bit lead
 * encryption key is a compatibility fallback so production does not need a
 * plaintext recipient hash or an extra unprovisioned secret at first rollout.
 */
export function hashRecipient(
  channel: CommunicationChannel,
  recipient: string,
  secret = process.env.COMMUNICATIONS_HASH_SECRET || process.env.LEAD_ENCRYPTION_KEY_B64
): string {
  if (!secret || secret.length < 32) {
    throw new RecipientHashConfigurationError(
      'Recipient hashing is not configured. Set COMMUNICATIONS_HASH_SECRET or LEAD_ENCRYPTION_KEY_B64.'
    );
  }
  const normalized = normalizeRecipient(channel, recipient);
  const key = crypto.createHash('sha256').update(secret, 'utf8').digest();
  return crypto.createHmac('sha256', key).update(channel + '\0' + normalized, 'utf8').digest('hex');
}

/** Legacy SHA-256 value used by existing SMS opt-out rows before recipient_hash existed. */
export function legacyPhoneHash(recipient: string): string {
  const normalized = normalizeRecipient('sms', recipient);
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}
