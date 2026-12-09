import { describe, expect, it } from 'vitest';
import {
  canApproveCapability,
  canonicalJson,
  computeApprovalPayloadHash,
  validateApprovalForExecution,
} from '../../src/orchestration/domain/approval';

describe('payload-bound human approvals', () => {
  const payload = {
    workspaceId: 'tenant-a',
    capabilityId: 'communication.email.send',
    resource: { type: 'lead', id: 'lead-1' },
    payload: { body: 'Hello', subject: 'First contact', template: { b: 2, a: 1 } },
  };

  it('canonicalizes object key order and calculates a stable SHA-256 hash', () => {
    expect(canonicalJson({ z: 1, a: { d: true, c: false } }))
      .toBe(canonicalJson({ a: { c: false, d: true }, z: 1 }));
    expect(computeApprovalPayloadHash(payload)).toBe(computeApprovalPayloadHash({
      ...payload,
      payload: { template: { a: 1, b: 2 }, subject: 'First contact', body: 'Hello' },
    }));
  });

  it('binds the approval hash to tenant, capability, resource and content', () => {
    const hash = computeApprovalPayloadHash(payload);
    expect(computeApprovalPayloadHash({ ...payload, workspaceId: 'tenant-b' })).not.toBe(hash);
    expect(computeApprovalPayloadHash({ ...payload, capabilityId: 'communication.sms.send' })).not.toBe(hash);
    expect(computeApprovalPayloadHash({ ...payload, resource: { type: 'lead', id: 'lead-2' } })).not.toBe(hash);
    expect(computeApprovalPayloadHash({ ...payload, payload: { ...payload.payload, body: 'Changed' } })).not.toBe(hash);
  });

  it('rejects non-JSON values, non-finite numbers and circular references', () => {
    expect(() => canonicalJson({ value: undefined })).toThrow(/JSON values only/);
    expect(() => canonicalJson({ value: Number.NaN })).toThrow(/non-finite/);
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(() => canonicalJson(cycle)).toThrow(/circular/);
  });

  it('accepts an unexpired independent approval for the exact payload', () => {
    const hash = computeApprovalPayloadHash(payload);
    expect(validateApprovalForExecution({
      status: 'approved',
      payloadHash: hash,
      expiresAt: '2026-12-10T00:00:00.000Z',
      requestedBy: 'requester-1',
      decidedBy: 'approver-2',
    }, hash, new Date('2026-12-09T12:00:00.000Z'))).toEqual({ valid: true });
  });

  it('blocks pending, expired, changed-payload, missing-approver and self-approved decisions', () => {
    const hash = computeApprovalPayloadHash(payload);
    const base = {
      payloadHash: hash,
      expiresAt: '2026-12-10T00:00:00.000Z',
      requestedBy: 'requester-1',
      decidedBy: 'approver-2',
    };
    const now = new Date('2026-12-09T12:00:00.000Z');
    expect(validateApprovalForExecution({ ...base, status: 'pending' }, hash, now))
      .toEqual({ valid: false, reason: 'NOT_APPROVED' });
    expect(validateApprovalForExecution({ ...base, status: 'approved', expiresAt: '2026-12-09T11:59:00Z' }, hash, now))
      .toEqual({ valid: false, reason: 'EXPIRED' });
    expect(validateApprovalForExecution({ ...base, status: 'approved' }, 'different-hash', now))
      .toEqual({ valid: false, reason: 'PAYLOAD_CHANGED' });
    expect(validateApprovalForExecution({ ...base, status: 'approved', decidedBy: null }, hash, now))
      .toEqual({ valid: false, reason: 'APPROVER_MISSING' });
    expect(validateApprovalForExecution({ ...base, status: 'approved', decidedBy: 'requester-1' }, hash, now))
      .toEqual({ valid: false, reason: 'SELF_APPROVAL' });
  });

  it('checks approver roles against the policy decision', () => {
    expect(canApproveCapability('admin', ['admin', 'owner'])).toBe(true);
    expect(canApproveCapability('user', ['admin', 'owner'])).toBe(false);
    expect(canApproveCapability('finance_admin', ['finance_admin', 'owner'])).toBe(true);
  });
});
