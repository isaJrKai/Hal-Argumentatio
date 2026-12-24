import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leads, proposals } from '../../src/db/schema';
import { createProposalDraft } from '../../src/services/crm/proposalDraft';

const recordWorkEventMock = vi.fn();
vi.mock('../../src/lib/workLedger', () => ({
  recordWorkEvent: (...args: any[]) => recordWorkEventMock(...args)
}));

function makeDatabase(lead: any) {
  const writes: Array<{ table: unknown; value: any }> = [];
  const transactionCalls: any[] = [];
  const tx = {
    insert: (table: unknown) => ({
      values: async (value: any) => {
        writes.push({ table, value });
      }
    })
  };
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: async () => table === leads && lead ? [lead] : []
        })
      })
    }),
    transaction: async (callback: (tx: any) => Promise<any>) => callback(tx)
  };
  return { db, writes, transactionCalls };
}

describe('createProposalDraft', () => {
  beforeEach(() => recordWorkEventMock.mockReset());
  afterEach(() => vi.clearAllMocks());

  it('persists a draft only for a verified non-synthetic tenant lead and writes Work History', async () => {
    const lead = {
      id: 'lead-1',
      contractorId: 'tenant-a',
      businessName: 'Prairie Heating',
      ownerName: 'Alex',
      verificationStatus: 'VERIFIED',
      isSynthetic: false
    };
    const { db, writes } = makeDatabase(lead);
    recordWorkEventMock.mockResolvedValue(undefined);

    const result = await createProposalDraft(db, {
      contractorId: 'tenant-a',
      leadId: 'lead-1',
      packageTier: 'Growth',
      monthlyRetainerUsd: 1500,
      setupFeeUsd: 750,
      auditScores: { mobileSpeedScore: 82, seoHealthScore: 76, sslStatus: 'secured' },
      actor: { actorType: 'agent', actorId: 'hal-assistant', sourceModule: 'hal_ai_proposal' }
    });

    expect(result.kind).toBe('created');
    if (result.kind !== 'created') throw new Error('expected a draft');
    expect(result.proposal).toMatchObject({
      leadId: 'lead-1',
      clientName: 'Alex',
      companyName: 'Prairie Heating',
      packageTier: 'Growth',
      monthlyRetainerUsd: 1500,
      setupFeeUsd: 750,
      roiEstimateAnnualUsd: null,
      persistenceStatus: 'persisted_draft'
    });
    expect(writes).toHaveLength(1);
    expect(writes[0].table).toBe(proposals);
    expect(writes[0].value).toMatchObject({
      contractorId: 'tenant-a',
      leadId: 'lead-1',
      status: 'draft'
    });
    expect(recordWorkEventMock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      contractorId: 'tenant-a',
      eventType: 'proposal.generated',
      actorType: 'agent',
      actorId: 'hal-assistant',
      payload: expect.objectContaining({
        approvalStatus: 'draft',
        externalCommunicationSent: false
      })
    }));
  });

  it('refuses unverified and synthetic leads', async () => {
    for (const lead of [
      { id: 'lead-2', contractorId: 'tenant-a', businessName: 'Unknown', verificationStatus: 'UNVERIFIED_STAGING', isSynthetic: false },
      { id: 'lead-3', contractorId: 'tenant-a', businessName: 'Synthetic', verificationStatus: 'VERIFIED', isSynthetic: true }
    ]) {
      const { db, writes } = makeDatabase(lead);
      const result = await createProposalDraft(db, {
        contractorId: 'tenant-a',
        leadId: lead.id,
        packageTier: 'Growth',
        monthlyRetainerUsd: 1000,
        setupFeeUsd: 500,
        actor: { actorType: 'human', actorId: 'operator-a', sourceModule: 'proposal_studio' }
      });
      expect(result.kind).toBe('unverified');
      expect(writes).toHaveLength(0);
    }
  });

  it('refuses invalid pricing rather than guessing commercial values', async () => {
    const { db, writes } = makeDatabase({
      id: 'lead-1',
      contractorId: 'tenant-a',
      businessName: 'Prairie Heating',
      verificationStatus: 'VERIFIED',
      isSynthetic: false
    });
    const result = await createProposalDraft(db, {
      contractorId: 'tenant-a',
      leadId: 'lead-1',
      packageTier: 'Growth',
      monthlyRetainerUsd: 0,
      setupFeeUsd: 500,
      actor: { actorType: 'agent', actorId: 'hal-assistant', sourceModule: 'hal_ai_proposal' }
    });
    expect(result.kind).toBe('invalid');
    expect(writes).toHaveLength(0);
  });

  it('does not find another tenant lead by its identifier', async () => {
    const { db, writes } = makeDatabase(null);
    const result = await createProposalDraft(db, {
      contractorId: 'tenant-b',
      leadId: 'lead-tenant-a',
      packageTier: 'Growth',
      monthlyRetainerUsd: 1000,
      setupFeeUsd: 500,
      actor: { actorType: 'agent', actorId: 'hal-assistant', sourceModule: 'hal_ai_proposal' }
    });
    expect(result.kind).toBe('not_found');
    expect(writes).toHaveLength(0);
  });
});
