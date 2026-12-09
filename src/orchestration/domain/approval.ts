import { createHash } from 'node:crypto';
import type { WorkspaceRole } from './capability';

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

function canonicalize(value: unknown, stack: WeakSet<object>): string {
  if (value === null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value) as string;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Approval payload contains a non-finite number.');
    return JSON.stringify(value);
  }
  if (typeof value !== 'object') {
    throw new Error('Approval payload must contain JSON values only.');
  }

  if (stack.has(value)) throw new Error('Approval payload contains a circular reference.');
  stack.add(value);
  try {
    if (Array.isArray(value)) {
      return '[' + value.map((item) => canonicalize(item, stack)).join(',') + ']';
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error('Approval payload must contain plain JSON objects.');
    }

    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const entries = keys.map((key) => {
      if (key === '__proto__' || key === 'prototype' || key === 'constructor') {
        throw new Error('Approval payload contains a prohibited object key.');
      }
      return JSON.stringify(key) + ':' + canonicalize(record[key], stack);
    });
    return '{' + entries.join(',') + '}';
  } finally {
    stack.delete(value);
  }
}

export function canonicalJson(value: unknown): string {
  return canonicalize(value, new WeakSet<object>());
}

/**
 * Hashes the full authorization target, not just the editable message body.
 * Tenant, actor-independent capability, resource and input all participate.
 */
export function computeApprovalPayloadHash(input: {
  workspaceId: string;
  capabilityId: string;
  resource: { type: string; id: string };
  payload: unknown;
}): string {
  if (!input.workspaceId || !input.capabilityId || !input.resource?.type || !input.resource?.id) {
    throw new Error('Workspace, capability and resource are required for an approval hash.');
  }
  const canonical = canonicalJson({
    workspaceId: input.workspaceId,
    capabilityId: input.capabilityId,
    resource: input.resource,
    payload: input.payload,
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export interface ApprovalSnapshot {
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'cancelled';
  payloadHash: string;
  expiresAt: Date | string;
  requestedBy: string;
  decidedBy?: string | null;
}

export type ApprovalValidity =
  | { valid: true }
  | { valid: false; reason: 'NOT_APPROVED' | 'EXPIRED' | 'PAYLOAD_CHANGED' | 'APPROVER_MISSING' | 'SELF_APPROVAL' };

export function validateApprovalForExecution(
  approval: ApprovalSnapshot,
  currentPayloadHash: string,
  now = new Date()
): ApprovalValidity {
  if (approval.status !== 'approved') return { valid: false, reason: 'NOT_APPROVED' };
  const expiry = approval.expiresAt instanceof Date
    ? approval.expiresAt
    : new Date(approval.expiresAt);
  if (!Number.isFinite(expiry.getTime()) || expiry.getTime() <= now.getTime()) {
    return { valid: false, reason: 'EXPIRED' };
  }
  if (!approval.payloadHash || approval.payloadHash !== currentPayloadHash) {
    return { valid: false, reason: 'PAYLOAD_CHANGED' };
  }
  if (!approval.decidedBy) return { valid: false, reason: 'APPROVER_MISSING' };
  if (approval.decidedBy === approval.requestedBy) {
    return { valid: false, reason: 'SELF_APPROVAL' };
  }
  return { valid: true };
}

export function canApproveCapability(
  approverRole: WorkspaceRole,
  requiredRoles: readonly WorkspaceRole[]
): boolean {
  return requiredRoles.includes(approverRole);
}
