import { randomUUID } from 'node:crypto';
import type { CrmStage } from '../../lib/crmStateMachine';
import { canonicalizeStage, validateCrmTransition } from '../../lib/crmStateMachine';
import { leadEvents } from '../../db/schema';

export interface LeadStageTransitionActor {
  actorType: 'human' | 'agent' | 'system' | 'integration';
  actorId: string;
  sourceModule: string;
}

export interface RecordLeadStageTransitionInput {
  leadId: string;
  businessName: string;
  previousStage: string;
  nextStage: string;
  dealValue?: number | null;
  reason: string;
  correlationId?: string;
  actor: LeadStageTransitionActor;
}

export interface LeadStageTransitionResult {
  changed: boolean;
  previousStage: string;
  nextStage: string;
  eventType?: string;
}

/**
 * Shared application-domain transition writer.
 *
 * Call inside the same database transaction as the owning lead-row update.
 * It validates the canonical CRM state machine and appends the corresponding
 * lead event. The caller owns the tenant-scoped row update and Work History
 * envelope, allowing both HTTP routes and HAL tools to share identical rules.
 */
export async function recordLeadStageTransition(
  tx: any,
  input: RecordLeadStageTransitionInput
): Promise<LeadStageTransitionResult> {
  if (!input.leadId || !input.businessName || !input.previousStage || !input.nextStage) {
    throw new Error('Lead ID, business name, current stage and next stage are required.');
  }
  if (!input.actor?.actorId || !input.actor.actorType || !input.actor.sourceModule) {
    throw new Error('A valid transition actor and source module are required.');
  }
  const reason = String(input.reason || '').trim();
  if (reason.length < 16 || reason.length > 2000) {
    throw new Error('A meaningful transition evidence note between 16 and 2,000 characters is required.');
  }

  const previousStage = canonicalizeStage(input.previousStage);
  const nextStage = canonicalizeStage(input.nextStage);
  const validation = validateCrmTransition(input.previousStage, input.nextStage);
  if (!validation.valid) {
    throw new Error(validation.reason || 'The CRM transition is not permitted.');
  }
  if (previousStage === nextStage) {
    return { changed: false, previousStage, nextStage };
  }

  const eventTypeByStage: Partial<Record<CrmStage, string>> = {
    qualified: 'Qualified',
    sal: 'SalesAccepted',
    proposal: 'EstimateSent',
    closed_won: 'ClosedWon',
    closed_lost: 'ClosedLost',
    retained: 'Retained',
    churned: 'Churned',
    reactivated: 'Reopened'
  };
  const eventType = eventTypeByStage[nextStage as CrmStage] || 'StatusUpdated';

  await tx.insert(leadEvents).values({
    id: randomUUID(),
    leadId: input.leadId,
    eventType,
    previousStage: input.previousStage,
    newStage: input.nextStage,
    dealValue: input.dealValue ?? null,
    currency: 'USD',
    notes: reason,
    createdBy: input.actor.actorId
  });

  return { changed: true, previousStage, nextStage, eventType };
}
