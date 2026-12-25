export const CAPABILITY_IDS = [
  'workspace.context.read',
  'lead.qualify',
  'lead.enrich',
  'lead.notes.update',
  'task.create',
  'communication.draft',
  'communication.email.send',
  'communication.email.bulk_send',
  'communication.sms.send',
  'communication.whatsapp.send',
  'website.audit',
  'landing_page.generate_draft',
  'landing_page.publish',
  'campaign.activate',
  'finance.charge',
  'finance.refund',
  'contract.sign',
  'data.delete',
  'connector.credentials.update',
] as const;

export type CapabilityId = typeof CAPABILITY_IDS[number];
export type CapabilityRisk = 'low' | 'normal' | 'high' | 'critical';
export type ActorType = 'human' | 'agent' | 'system' | 'integration';
export type WorkspaceRole = 'user' | 'admin' | 'finance_admin' | 'owner';

export interface CapabilityDefinition {
  id: CapabilityId;
  risk: CapabilityRisk;
  requiresApproval: boolean;
  requiredApproverRoles: readonly WorkspaceRole[];
  description: string;
}

/**
 * Stable capability catalogue. User/model prose is never used to resolve an
 * operation's permission class; the dispatcher must supply one of these IDs.
 */
export const CAPABILITY_DEFINITIONS: Readonly<Record<CapabilityId, CapabilityDefinition>> = {
  'workspace.context.read': {
    id: 'workspace.context.read', risk: 'low', requiresApproval: false,
    requiredApproverRoles: [], description: 'Read the authenticated workspace context.',
  },
  'lead.qualify': {
    id: 'lead.qualify', risk: 'low', requiresApproval: false,
    requiredApproverRoles: [], description: 'Classify and qualify a saved lead.',
  },
  'lead.enrich': {
    id: 'lead.enrich', risk: 'normal', requiresApproval: false,
    requiredApproverRoles: [], description: 'Enrich a lead using permitted sources.',
  },
  'lead.notes.update': {
    id: 'lead.notes.update', risk: 'normal', requiresApproval: false,
    requiredApproverRoles: [], description: 'Update internal notes on a tenant-owned lead.',
  },
  'task.create': {
    id: 'task.create', risk: 'normal', requiresApproval: false,
    requiredApproverRoles: [], description: 'Create an internal human or agent work task.',
  },
  'communication.draft': {
    id: 'communication.draft', risk: 'low', requiresApproval: false,
    requiredApproverRoles: [], description: 'Generate a draft without contacting a recipient.',
  },
  'communication.email.send': {
    id: 'communication.email.send', risk: 'high', requiresApproval: false,
    requiredApproverRoles: ['admin', 'owner'],
    description: 'Submit one consented email through the governed outbox.',
  },
  'communication.email.bulk_send': {
    id: 'communication.email.bulk_send', risk: 'critical', requiresApproval: true,
    requiredApproverRoles: ['admin', 'owner'],
    description: 'Submit a multi-recipient email operation.',
  },
  'communication.sms.send': {
    id: 'communication.sms.send', risk: 'high', requiresApproval: true,
    requiredApproverRoles: ['admin', 'owner'],
    description: 'Submit one consented SMS through the governed outbox.',
  },
  'communication.whatsapp.send': {
    id: 'communication.whatsapp.send', risk: 'high', requiresApproval: true,
    requiredApproverRoles: ['admin', 'owner'],
    description: 'WhatsApp outbound; unavailable until an audited provider adapter is enabled.',
  },
  'website.audit': {
    id: 'website.audit', risk: 'low', requiresApproval: false,
    requiredApproverRoles: [], description: 'Perform a read-only website audit.',
  },
  'landing_page.generate_draft': {
    id: 'landing_page.generate_draft', risk: 'normal', requiresApproval: false,
    requiredApproverRoles: [], description: 'Generate an unpublished landing-page draft.',
  },
  'landing_page.publish': {
    id: 'landing_page.publish', risk: 'high', requiresApproval: true,
    requiredApproverRoles: ['admin', 'owner'],
    description: 'Publish a landing page to a public domain.',
  },
  'campaign.activate': {
    id: 'campaign.activate', risk: 'high', requiresApproval: true,
    requiredApproverRoles: ['admin', 'owner'],
    description: 'Activate a campaign or its external distribution.',
  },
  'finance.charge': {
    id: 'finance.charge', risk: 'critical', requiresApproval: true,
    requiredApproverRoles: ['finance_admin', 'owner'],
    description: 'Create or initiate a charge.',
  },
  'finance.refund': {
    id: 'finance.refund', risk: 'critical', requiresApproval: true,
    requiredApproverRoles: ['finance_admin', 'owner'],
    description: 'Issue a refund.',
  },
  'contract.sign': {
    id: 'contract.sign', risk: 'critical', requiresApproval: true,
    requiredApproverRoles: ['owner'],
    description: 'Request a named human signature on a contract.',
  },
  'data.delete': {
    id: 'data.delete', risk: 'critical', requiresApproval: true,
    requiredApproverRoles: ['admin', 'owner'],
    description: 'Delete tenant or customer data.',
  },
  'connector.credentials.update': {
    id: 'connector.credentials.update', risk: 'high', requiresApproval: true,
    requiredApproverRoles: ['admin', 'owner'],
    description: 'Change encrypted provider connection credentials.',
  },
};
