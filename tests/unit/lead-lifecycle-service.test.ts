import { describe, expect, it, vi } from 'vitest';
import { recordLeadStageTransition } from '../../src/services/crm/leadLifecycle';

function makeTransaction() {
  const writes: Array<{ table: unknown; value: any }> = [];
  const tx = {
    insert: (table: unknown) => ({
      values: async (value: any) => {
        writes.push({ table, value });
        return undefined;
      }
    })
  };
  return { tx, writes };
}

describe('recordLeadStageTransition', () => {
  const actor = { actorType: 'agent' as const, actorId: 'hal-assistant', sourceModule: 'hal_ai_crm' };

  it('persists a qualified lead event with tenant-independent actor provenance and evidence', async () => {
    const { tx, writes } = makeTransaction();
    const result = await recordLeadStageTransition(tx, {
      leadId: 'lead-1',
      businessName: 'Prairie Heating',
      previousStage: 'new',
      nextStage: 'qualified',
      dealValue: 1800,
      reason: 'Verified business identity and confirmed the owner is accepting estimates.',
      correlationId: 'mission-1',
      actor
    });

    expect(result).toMatchObject({
      changed: true,
      previousStage: 'new',
      nextStage: 'qualified',
      eventType: 'Qualified'
    });
    expect(writes).toHaveLength(1);
    expect(writes[0].value).toMatchObject({
      leadId: 'lead-1',
      eventType: 'Qualified',
      previousStage: 'new',
      newStage: 'qualified',
      dealValue: 1800,
      createdBy: 'hal-assistant'
    });
    expect(writes[0].value.notes).toContain('Verified business identity');
  });

  it('rejects an illegal CRM transition without writing an event', async () => {
    const { tx, writes } = makeTransaction();
    await expect(recordLeadStageTransition(tx, {
      leadId: 'lead-1',
      businessName: 'Prairie Heating',
      previousStage: 'new',
      nextStage: 'closed_won',
      reason: 'The model thinks this is likely to become a customer.',
      actor
    })).rejects.toThrow('Illegal CRM pipeline transition');
    expect(writes).toHaveLength(0);
  });

  it('rejects missing or weak evidence notes', async () => {
    const { tx, writes } = makeTransaction();
    await expect(recordLeadStageTransition(tx, {
      leadId: 'lead-1',
      businessName: 'Prairie Heating',
      previousStage: 'new',
      nextStage: 'qualified',
      reason: 'Seems good',
      actor
    })).rejects.toThrow('evidence note');
    expect(writes).toHaveLength(0);
  });

  it('does not append another event for an idempotent same-stage update', async () => {
    const { tx, writes } = makeTransaction();
    const result = await recordLeadStageTransition(tx, {
      leadId: 'lead-1',
      businessName: 'Prairie Heating',
      previousStage: 'qualified',
      nextStage: 'qualified',
      reason: 'The lead remains at the qualified stage after review.',
      actor
    });

    expect(result.changed).toBe(false);
    expect(writes).toHaveLength(0);
  });
});
