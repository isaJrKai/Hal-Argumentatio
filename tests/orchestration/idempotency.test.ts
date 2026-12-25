import { describe, expect, it } from 'vitest';
import { isSameIdempotentRequest } from '../../src/orchestration/http/routes';

describe('workflow request idempotency', () => {
  const requestHash = 'a'.repeat(64);

  it('allows a replay of the exact canonical request', () => {
    expect(isSameIdempotentRequest(requestHash, requestHash)).toBe(true);
  });

  it('rejects reuse with a different workflow or request body hash', () => {
    expect(isSameIdempotentRequest('b'.repeat(64), requestHash)).toBe(false);
  });

  it('fails closed when the stored command hash is missing or malformed', () => {
    expect(isSameIdempotentRequest(null, requestHash)).toBe(false);
    expect(isSameIdempotentRequest(undefined, requestHash)).toBe(false);
    expect(isSameIdempotentRequest('not-a-hash', requestHash)).toBe(false);
  });
});
