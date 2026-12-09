import {
  CAPABILITY_DEFINITIONS,
  type ActorType,
  type CapabilityId,
  type WorkspaceRole,
} from './capability';

export type ConsentContext = 'opted_in' | 'all_opted_in' | 'opted_out' | 'missing' | 'unknown';

export interface PolicyContext {
  recipientCount?: number;
  consentStatus?: ConsentContext;
  /** Unknown defaults to first contact and therefore requires approval. */
  isFirstExternalContact?: boolean;
  whatsappOutboundEnabled?: boolean;
  namedHumanSigner?: boolean;
}

export interface PolicyActor {
  type: ActorType;
  id: string;
  role: WorkspaceRole;
}

export interface PolicyRequest {
  workspaceId: string;
  actor: PolicyActor;
  capabilityId: string;
  context?: PolicyContext;
}

export interface PolicyDecision {
  decision: 'allow' | 'require_approval' | 'deny';
  policyId: string;
  policyVersion: number;
  capabilityId: string;
  reasonCode: string;
  reason: string;
  requiredApproverRoles: readonly WorkspaceRole[];
  expiresInSeconds: number | null;
}

const APPROVAL_TTL_SECONDS = 24 * 60 * 60;

function deny(
  capabilityId: string,
  reasonCode: string,
  reason: string
): PolicyDecision {
  return {
    decision: 'deny',
    policyId: 'hal_typed_capability_policy',
    policyVersion: 1,
    capabilityId,
    reasonCode,
    reason,
    requiredApproverRoles: [],
    expiresInSeconds: null,
  };
}

function requireApproval(
  capabilityId: string,
  requiredRoles: readonly WorkspaceRole[],
  reasonCode: string,
  reason: string
): PolicyDecision {
  return {
    decision: 'require_approval',
    policyId: 'hal_typed_capability_policy',
    policyVersion: 1,
    capabilityId,
    reasonCode,
    reason,
    requiredApproverRoles: requiredRoles,
    expiresInSeconds: APPROVAL_TTL_SECONDS,
  };
}

function allow(capabilityId: string, reasonCode = 'CAPABILITY_ALLOWED', reason = 'The typed capability is permitted by the current workspace policy.'): PolicyDecision {
  return {
    decision: 'allow',
    policyId: 'hal_typed_capability_policy',
    policyVersion: 1,
    capabilityId,
    reasonCode,
    reason,
    requiredApproverRoles: [],
    expiresInSeconds: null,
  };
}

function consentBlock(context: PolicyContext, required: 'opted_in' | 'all_opted_in'): PolicyDecision | null {
  const accepted = context.consentStatus === required ||
    (required === 'opted_in' && context.consentStatus === 'all_opted_in');
  if (accepted) return null;

  if (context.consentStatus === 'opted_out') {
    return deny('communication', 'RECIPIENT_OPTED_OUT', 'The recipient has opted out. The communication must not be sent.');
  }
  return deny('communication', 'CONSENT_NOT_VERIFIED', 'Recorded recipient consent is required before an external communication can be queued.');
}

export function evaluateCapabilityPolicy(request: PolicyRequest): PolicyDecision {
  const capabilityId = request.capabilityId;
  if (!request.workspaceId || !request.actor?.id || !request.actor.role) {
    return deny(capabilityId, 'AUTHENTICATED_WORKSPACE_REQUIRED', 'An authenticated workspace actor is required.');
  }

  if (!Object.prototype.hasOwnProperty.call(CAPABILITY_DEFINITIONS, capabilityId)) {
    return deny(capabilityId, 'CAPABILITY_NOT_REGISTERED', 'This capability is not registered and cannot be executed.');
  }

  const capability = CAPABILITY_DEFINITIONS[capabilityId as CapabilityId];
  const context = request.context || {};

  if (capabilityId === 'communication.whatsapp.send' && context.whatsappOutboundEnabled !== true) {
    return deny(capabilityId, 'WHATSAPP_OUTBOUND_UNAVAILABLE', 'WhatsApp outbound remains disabled until a verified adapter and delivery reconciliation are enabled.');
  }

  if (capabilityId === 'communication.email.send') {
    const blocked = consentBlock(context, 'opted_in');
    if (blocked) return { ...blocked, capabilityId };
    if (context.isFirstExternalContact !== false) {
      return requireApproval(
        capabilityId as CapabilityId,
        capability.requiredApproverRoles,
        'FIRST_EXTERNAL_EMAIL',
        'First-contact email requires an eligible human workspace approver.'
      );
    }
  }

  if (capabilityId === 'communication.email.bulk_send') {
    const count = context.recipientCount ?? 0;
    if (!Number.isInteger(count) || count < 2) {
      return deny(capabilityId, 'BULK_RECIPIENT_COUNT_INVALID', 'Bulk email requires at least two explicitly selected recipients.');
    }
    const blocked = consentBlock(context, 'all_opted_in');
    if (blocked) return { ...blocked, capabilityId };
  }

  if (capabilityId === 'communication.sms.send') {
    const blocked = consentBlock(context, 'opted_in');
    if (blocked) return { ...blocked, capabilityId };
  }

  if (capabilityId === 'communication.whatsapp.send') {
    const blocked = consentBlock(context, 'opted_in');
    if (blocked) return { ...blocked, capabilityId };
  }

  if (capabilityId === 'contract.sign') {
    if (request.actor.type !== 'human' || context.namedHumanSigner !== true) {
      return deny(capabilityId, 'NAMED_HUMAN_SIGNER_REQUIRED', 'Contract execution must be performed by the named human signer; an AI agent cannot sign.');
    }
  }

  if (capability.requiresApproval) {
    return requireApproval(
      capabilityId,
      capability.requiredApproverRoles,
      'HUMAN_APPROVAL_REQUIRED',
      'This consequential capability requires a payload-bound human approval.'
    );
  }

  if (request.actor.type === 'agent' && capability.risk !== 'low' && capability.risk !== 'normal') {
    return requireApproval(
      capabilityId,
      capability.requiredApproverRoles.length > 0 ? capability.requiredApproverRoles : ['admin', 'owner'],
      'AGENT_ACTION_REQUIRES_HUMAN_APPROVAL',
      'An AI agent may request this action but cannot independently authorize its external effect.'
    );
  }

  return allow(capabilityId);
}
