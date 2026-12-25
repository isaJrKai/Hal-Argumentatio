import { describe, expect, it } from 'vitest';
import { hashRecipient, legacyPhoneHash, normalizeRecipient } from '../../src/services/communications/recipientHash';

describe('communications recipient hashing', () => {
  it('normalizes email addresses before hashing', () => {
    expect(normalizeRecipient('email', '  OWNER@Example.COM ')).toBe('owner@example.com');
    expect(hashRecipient('email', 'OWNER@example.com', 'a'.repeat(32)))
      .toBe(hashRecipient('email', ' owner@EXAMPLE.com ', 'a'.repeat(32)));
  });

  it('normalizes phone digits and creates a deterministic HMAC', () => {
    expect(normalizeRecipient('sms', '+1 (555) 123-4567')).toBe('+15551234567');
    expect(hashRecipient('sms', '+1 (555) 123-4567', 'b'.repeat(32)))
      .toBe(hashRecipient('sms', '+15551234567', 'b'.repeat(32)));
  });

  it('separates channels and secrets in the HMAC domain', () => {
    const emailHash = hashRecipient('email', 'owner@example.com', 'c'.repeat(32));
    const otherSecretHash = hashRecipient('email', 'owner@example.com', 'd'.repeat(32));
    const smsHash = hashRecipient('sms', '+15551234567', 'c'.repeat(32));
    expect(emailHash).not.toBe(otherSecretHash);
    expect(emailHash).not.toBe(smsHash);
  });

  it('retains a legacy phone hash for existing STOP opt-outs', () => {
    expect(legacyPhoneHash('+1 (555) 123-4567')).toBe(legacyPhoneHash('+15551234567'));
  });

  it('rejects invalid recipient formats and missing key material', () => {
    expect(() => normalizeRecipient('sms', '555-1234')).toThrow();
    expect(() => hashRecipient('email', 'owner@example.com', 'short')).toThrow();
  });
});
