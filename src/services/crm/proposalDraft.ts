import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { leads, proposals } from '../../db/schema';
import { recordWorkEvent } from '../../lib/workLedger';

export type ProposalPackageTier = 'Growth' | 'Dominance' | 'Enterprise';

export interface ProposalDraftInput {
  contractorId: string;
  leadId: string;
  packageTier: ProposalPackageTier;
  monthlyRetainerUsd: number;
  setupFeeUsd: number;
  auditScores?: {
    mobileSpeedScore?: number;
    seoHealthScore?: number;
    sslStatus?: 'secured' | 'missing' | 'unknown' | 'unverified';
  };
  actor: {
    actorType: 'human' | 'agent' | 'system' | 'integration';
    actorId: string;
    sourceModule: string;
  };
}

export type ProposalDraftResult =
  | { kind: 'invalid'; error: string }
  | { kind: 'not_found'; error: string }
  | { kind: 'unverified'; error: string }
  | { kind: 'created'; proposal: Record<string, any> };

/**
 * Creates a tenant-owned proposal draft from a verified lead and explicit
 * commercial inputs. It does not approve, sign, publish, email or otherwise
 * communicate the proposal. Those are separate human-controlled workflows.
 */
export async function createProposalDraft(db: any, input: ProposalDraftInput): Promise<ProposalDraftResult> {
  if (!input.contractorId || typeof input.leadId !== 'string' || !input.leadId.trim() ||
      !['Growth', 'Dominance', 'Enterprise'].includes(input.packageTier) ||
      !Number.isSafeInteger(input.monthlyRetainerUsd) || input.monthlyRetainerUsd <= 0 ||
      !Number.isSafeInteger(input.setupFeeUsd) || input.setupFeeUsd <= 0) {
    return {
      kind: 'invalid',
      error: 'A tenant, saved lead, supported package tier, and positive whole-dollar retainer and setup fee are required.'
    };
  }
  if (!input.actor?.actorId || !input.actor.actorType || !input.actor.sourceModule) {
    return { kind: 'invalid', error: 'A valid action actor and source module are required.' };
  }

  const scores = input.auditScores || {};
  if (input.auditScores !== undefined && (!input.auditScores || typeof input.auditScores !== 'object' || Array.isArray(input.auditScores))) {
    return { kind: 'invalid', error: 'Audit evidence must be a structured object.' };
  }
  for (const key of ['mobileSpeedScore', 'seoHealthScore'] as const) {
    const value = scores[key];
    if (value !== undefined && value !== null && (!Number.isFinite(value) || value < 0 || value > 100)) {
      return { kind: 'invalid', error: `${key} must be a recorded score from 0 to 100.` };
    }
  }
  if (scores.sslStatus !== undefined && !['secured', 'missing', 'unknown', 'unverified'].includes(scores.sslStatus)) {
    return { kind: 'invalid', error: 'sslStatus must use a supported measured state.' };
  }

  const [lead] = await db.select({
    id: leads.id,
    contractorId: leads.contractorId,
    businessName: leads.businessName,
    ownerName: leads.ownerName,
    verificationStatus: leads.verificationStatus,
    isSynthetic: leads.isSynthetic
  }).from(leads)
    .where(and(eq(leads.id, input.leadId.trim()), eq(leads.contractorId, input.contractorId)))
    .limit(1);

  if (!lead) return { kind: 'not_found', error: 'Lead not found or inaccessible in this workspace.' };
  if (lead.verificationStatus !== 'VERIFIED' || lead.isSynthetic) {
    return {
      kind: 'unverified',
      error: 'Only a verified, non-synthetic lead can receive a proposal draft. Verify the lead and review its evidence first.'
    };
  }

  const highlights: string[] = [];
  if (scores.mobileSpeedScore !== undefined) highlights.push(`Mobile Speed Score: ${scores.mobileSpeedScore}/100 (recorded audit value)`);
  if (scores.seoHealthScore !== undefined) highlights.push(`SEO Health Score: ${scores.seoHealthScore}/100 (recorded audit value)`);
  if (scores.sslStatus) highlights.push(`SSL Status: ${scores.sslStatus} (recorded audit value)`);

  const proposal = {
    id: 'prop_' + crypto.randomBytes(8).toString('hex'),
    leadId: lead.id,
    clientName: lead.ownerName?.trim() || lead.businessName,
    companyName: lead.businessName,
    preparedBy: 'HAL Business Intelligence Operations',
    packageTier: input.packageTier,
    currency: 'USD',
    monthlyRetainerUsd: input.monthlyRetainerUsd,
    setupFeeUsd: input.setupFeeUsd,
    deliverables: [
      'Core Web Vitals & Mobile Speed Optimization',
      'TLS and security configuration review',
      'Local SEO and business listing consistency',
      'Lead capture and notification workflow setup',
      'Monthly performance review using verified measurements'
    ],
    roiEstimateAnnualUsd: null,
    auditHighlights: highlights,
    validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    persistenceStatus: 'persisted_draft'
  };

  await db.transaction(async (tx: any) => {
    await tx.insert(proposals).values({
      id: proposal.id,
      contractorId: input.contractorId,
      leadId: lead.id,
      status: 'draft',
      content: proposal,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    await recordWorkEvent(tx, {
      contractorId: input.contractorId,
      eventType: 'proposal.generated',
      entityType: 'lead',
      entityId: lead.id,
      actorType: input.actor.actorType,
      actorId: input.actor.actorId,
      sourceModule: input.actor.sourceModule,
      correlationId: proposal.id,
      summary: `Generated a proposal draft for ${lead.businessName}; it has not been approved, signed or sent.`,
      payload: {
        proposalId: proposal.id,
        workflowId: lead.id,
        packageTier: input.packageTier,
        monthlyRetainerUsd: input.monthlyRetainerUsd,
        setupFeeUsd: input.setupFeeUsd,
        persistenceStatus: 'persisted_draft',
        approvalStatus: 'draft',
        externalCommunicationSent: false
      }
    });
  });

  return { kind: 'created', proposal };
}
