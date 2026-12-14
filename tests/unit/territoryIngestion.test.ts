import { describe, expect, it } from 'vitest';
import { auditLogs, leads, leadEvents, workEvents, workTasks } from '../../src/db/schema.ts';
import { ingestTerritoryCandidates } from '../../src/services/territoryIngestion';

function makeDatabase(
  existingRows: Array<{ businessName: string; city: string; niche: string }> = [],
  transactionRows: Array<{ businessName: string; city: string; niche: string }> = existingRows
) {
  const writes: Array<{ table: unknown; value: any }> = [];
  const database = {
    select: () => ({
      from: () => ({
        where: async () => existingRows
      })
    }),
    transaction: async (callback: (tx: any) => Promise<any>) => callback({
      execute: async () => undefined,
      select: () => ({
        from: () => ({
          where: async () => transactionRows
        })
      }),
      insert: (table: unknown) => ({
        values: (value: any) => {
          writes.push({ table, value });
          return {
            returning: async () => [value]
          };
        }
      })
    })
  };
  return { database: database as any, writes };
}

describe('ingestTerritoryCandidates', () => {
  it('deduplicates against existing records and within the same import', async () => {
    const { database, writes } = makeDatabase([
      { businessName: 'North HVAC', city: 'Winnipeg', niche: 'HVAC' }
    ]);

    const result = await ingestTerritoryCandidates(database, 'tenant-a', [
      { businessName: ' North   HVAC ', city: 'Winnipeg', serviceType: 'HVAC' },
      { businessName: 'South HVAC', city: 'Winnipeg', serviceType: 'HVAC' },
      { businessName: 'south hvac', city: ' Winnipeg ', serviceType: ' hvac ' },
      { businessName: '', city: 'Winnipeg', serviceType: 'HVAC' }
    ], { sourceModule: 'hal_ai_territory_discovery' });

    const insertedLeads = writes.filter(write => write.table === leads);
    expect(result.count).toBe(1);
    expect(result.skippedCount).toBe(3);
    expect(result.queuedTasks).toBe(1);
    expect(insertedLeads).toHaveLength(1);
    expect(insertedLeads[0].value.businessName).toBe('South HVAC');
    expect(writes.filter(write => write.table === leadEvents)).toHaveLength(1);
    expect(writes.filter(write => write.table === workTasks)).toHaveLength(1);
    expect(writes.filter(write => write.table === workEvents)).toHaveLength(2);
    expect(writes.filter(write => write.table === auditLogs)).toHaveLength(1);
  });

  it('keeps imported prospects unverified and encrypts contact details', async () => {
    const { database, writes } = makeDatabase();

    const result = await ingestTerritoryCandidates(database, 'tenant-a', [{
      businessName: 'Prairie Heating',
      city: 'Winnipeg',
      serviceType: 'HVAC',
      email: 'dispatch@example.test',
      phone: '+12045550123',
      verificationStatus: 'VERIFIED',
      dnsVerified: true,
      groundingEvidence: { source: 'search' }
    }]);

    const lead = writes.find(write => write.table === leads)?.value;
    expect(result.count).toBe(1);
    expect(lead.verificationStatus).toBe('UNVERIFIED_STAGING');
    expect(lead.dnsVerified).toBe(false);
    expect(lead.email).toBe('[ENCRYPTED]');
    expect(lead.phone).toBe('[ENCRYPTED]');
    expect(lead.emailEncrypted).toBeTruthy();
    expect(lead.phoneEncrypted).toBeTruthy();
    expect(lead.emailEncrypted).not.toBe('dispatch@example.test');
    expect(lead.phoneEncrypted).not.toBe('+12045550123');
  });


  it('rechecks duplicates under the tenant transaction lock before writing', async () => {
    const { database, writes } = makeDatabase(
      [],
      [{ businessName: 'Concurrent HVAC', city: 'Winnipeg', niche: 'HVAC' }]
    );

    const result = await ingestTerritoryCandidates(database, 'tenant-a', [
      { businessName: 'Concurrent HVAC', city: 'Winnipeg', serviceType: 'HVAC' }
    ]);

    expect(result.count).toBe(0);
    expect(result.skippedCount).toBe(1);
    expect(writes).toHaveLength(0);
  });

  it('does not write when no valid candidates remain', async () => {
    const { database, writes } = makeDatabase();
    const result = await ingestTerritoryCandidates(database, 'tenant-a', [
      { businessName: 'Missing service type', city: 'Winnipeg' }
    ]);

    expect(result.count).toBe(0);
    expect(result.skippedCount).toBe(1);
    expect(writes).toHaveLength(0);
  });

  it('rejects imports without an authenticated tenant', async () => {
    const { database } = makeDatabase();
    await expect(ingestTerritoryCandidates(database, '', [
      { businessName: 'Prairie Heating', city: 'Winnipeg', serviceType: 'HVAC' }
    ])).rejects.toThrow('An authenticated workspace is required');
  });
});
