import { describe, expect, it } from 'vitest';
import { evaluateCapabilityPolicy } from '../../src/orchestration/domain/policy';

const human = { type: 'human' as const, id: 'operator-1', role: 'user' as const };
const agent = { type: 'agent' as const, id: 'hal-assistant', role: 'user' as const };
const workspaceId = 'tenant-a';

describe('typed capability policy', () => {
  it('allows read, draft and internal task creation without external side effects', () => {
    for (const capabilityId of ['workspace.context.read', 'communication.draft', 'task.create']) {
      expect(evaluateCapabilityPolicy({ workspaceId, actor: human, capabilityId }).decision).toBe('allow');
    }
  });

  it('denies unregistered capability names rather than inferring permissions from prose', () => {
    const decision = evaluateCapabilityPolicy({
      workspaceId,
      actor: human,
      capabilityId: 'send_everything_now',
    });
    expect(decision).toMatchObject({
      decision: 'deny',
      reasonCode: 'CAPABILITY_NOT_REGISTERED',
    });
  });

  it('requires verified consent and approval for first-contact email', () => {
    const missingConsent = evaluateCapabilityPolicy({
      workspaceId, actor: human, capabilityId: 'communication.email.send',
    });
    expect(missingConsent).toMatchObject({ decision: 'deny', reasonCode: 'CONSENT_NOT_VERIFIED' });

    const firstContact = evaluateCapabilityPolicy({
      workspaceId,
      actor: human,
      capabilityId: 'communication.email.send',
      context: { consentStatus: 'opted_in', isFirstExternalContact: true },
    });
    expect(firstContact).toMatchObject({
      decision: 'require_approval',
      reasonCode: 'FIRST_EXTERNAL_EMAIL',
      requiredApproverRoles: ['admin', 'owner'],
    });
  });

  it('allows a consented repeat email by a human but not an AI agent', () => {
    const context = { consentStatus: 'opted_in' as const, isFirstExternalContact: false };
    expect(evaluateCapabilityPolicy({
      workspaceId, actor: human, capabilityId: 'communication.email.send', context,
    }).decision).toBe('allow');

    expect(evaluateCapabilityPolicy({
      workspaceId, actor: agent, capabilityId: 'communication.email.send', context,
    })).toMatchObject({
      decision: 'require_approval',
      reasonCode: 'AGENT_ACTION_REQUIRES_HUMAN_APPROVAL',
    });
  });

  it('requires a verified consent record and a human approval for all SMS', () => {
    expect(evaluateCapabilityPolicy({
      workspaceId, actor: human, capabilityId: 'communication.sms.send',
    })).toMatchObject({ decision: 'deny', reasonCode: 'CONSENT_NOT_VERIFIED' });

    expect(evaluateCapabilityPolicy({
      workspaceId,
      actor: human,
      capabilityId: 'communication.sms.send',
      context: { consentStatus: 'opted_in' },
    })).toMatchObject({
      decision: 'require_approval',
      reasonCode: 'HUMAN_APPROVAL_REQUIRED',
      requiredApproverRoles: ['admin', 'owner'],
    });
  });

  it('requires every bulk recipient to have consent and validates the recipient count', () => {
    expect(evaluateCapabilityPolicy({
      workspaceId,
      actor: human,
      capabilityId: 'communication.email.bulk_send',
      context: { recipientCount: 1, consentStatus: 'all_opted_in' },
    })).toMatchObject({ decision: 'deny', reasonCode: 'BULK_RECIPIENT_COUNT_INVALID' });

    expect(evaluateCapabilityPolicy({
      workspaceId,
      actor: human,
      capabilityId: 'communication.email.bulk_send',
      context: { recipientCount: 12, consentStatus: 'unknown' },
    })).toMatchObject({ decision: 'deny', reasonCode: 'CONSENT_NOT_VERIFIED' });

    expect(evaluateCapabilityPolicy({
      workspaceId,
      actor: human,
      capabilityId: 'communication.email.bulk_send',
      context: { recipientCount: 12, consentStatus: 'all_opted_in' },
    }).decision).toBe('require_approval');
  });

  it('keeps WhatsApp outbound disabled even when the recipient has consented', () => {
    expect(evaluateCapabilityPolicy({
      workspaceId,
      actor: human,
      capabilityId: 'communication.whatsapp.send',
      context: { consentStatus: 'opted_in' },
    })).toMatchObject({ decision: 'deny', reasonCode: 'WHATSAPP_OUTBOUND_UNAVAILABLE' });
  });

  it('requires role-appropriate approvals for financial, publishing and deletion actions', () => {
    const cases = [
      ['finance.refund', ['finance_admin', 'owner']],
      ['finance.charge', ['finance_admin', 'owner']],
      ['landing_page.publish', ['admin', 'owner']],
      ['campaign.activate', ['admin', 'owner']],
      ['data.delete', ['admin', 'owner']],
      ['connector.credentials.update', ['admin', 'owner']],
    ] as const;
    for (const [capabilityId, roles] of cases) {
      const decision = evaluateCapabilityPolicy({ workspaceId, actor: human, capabilityId });
      expect(decision.decision).toBe('require_approval');
      expect(decision.requiredApproverRoles).toEqual(roles);
    }
  });

  it('allows only a named human to request contract signing', () => {
    expect(evaluateCapabilityPolicy({
      workspaceId, actor: agent, capabilityId: 'contract.sign', context: { namedHumanSigner: true },
    })).toMatchObject({ decision: 'deny', reasonCode: 'NAMED_HUMAN_SIGNER_REQUIRED' });

    expect(evaluateCapabilityPolicy({
      workspaceId, actor: human, capabilityId: 'contract.sign', context: { namedHumanSigner: true },
    })).toMatchObject({ decision: 'require_approval', requiredApproverRoles: ['owner'] });
  });

  it('requires authenticated tenant and actor context', () => {
    expect(evaluateCapabilityPolicy({
      workspaceId: '', actor: human, capabilityId: 'workspace.context.read',
    })).toMatchObject({ decision: 'deny', reasonCode: 'AUTHENTICATED_WORKSPACE_REQUIRED' });
  });
});
