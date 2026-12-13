import { describe, expect, it } from 'vitest';
import { buildCampaignPerformanceRows } from '../../src/lib/revenueCampaignMetrics';

describe('campaign performance attribution and economics', () => {
  it('calculates CAC and ROAS from recorded spend and lead-linked revenue', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Bathroom Reno - Search', cost: 1000, impressions: 20000, clicks: 300 }],
      [{ id: 'lead-1', status: 'closed_won' }, { id: 'lead-2', status: 'qualified' }],
      [
        { leadId: 'lead-1', utmCampaign: 'Bathroom Reno - Search' },
        { leadId: 'lead-2', utmCampaign: 'Bathroom Reno - Search' },
      ],
      [{ leadId: 'lead-1', amountUsd: 5000 }],
    );

    expect(rows).toEqual([{
      campaign: 'Bathroom Reno - Search',
      spend: 1000,
      impressions: 20000,
      clicks: 300,
      leads: 2,
      qualified: 2,
      sal: 1,
      customers: 1,
      revenue: 5000,
      cac: 1000,
      roas: 5,
    }]);
  });

  it('excludes leads with multiple distinct campaign attributions instead of choosing arbitrarily', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 500, impressions: 1000, clicks: 50 }],
      [{ id: 'lead-1', status: 'closed_won' }],
      [
        { leadId: 'lead-1', utmCampaign: 'Campaign A' },
        { leadId: 'lead-1', utmCampaign: 'Campaign B' },
      ],
      [{ leadId: 'lead-1', amountUsd: 4000 }],
    );

    expect(rows).toEqual([{
      campaign: 'Campaign A',
      spend: 500,
      impressions: 1000,
      clicks: 50,
      leads: 0,
      qualified: 0,
      sal: 0,
      customers: 0,
      revenue: 0,
      cac: null,
      roas: null,
    }]);
  });

  it('does not create a Default Campaign row for leads without campaign attribution', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 250, impressions: 100, clicks: 10 }],
      [{ id: 'lead-unattributed', status: 'closed_won' }],
      [],
      [{ leadId: 'lead-unattributed', amountUsd: 900 }],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].campaign).toBe('Campaign A');
    expect(rows[0].leads).toBe(0);
    expect(rows[0].revenue).toBe(0);
    expect(rows[0].roas).toBeNull();
  });

  it('keeps CAC and ROAS unavailable when spend or recorded revenue is missing', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 0, impressions: 100, clicks: 10 }],
      [{ id: 'lead-1', status: 'closed_won' }],
      [{ leadId: 'lead-1', utmCampaign: 'Campaign A' }],
      [],
    );

    expect(rows[0].cac).toBeNull();
    expect(rows[0].roas).toBeNull();
  });

  it('ignores malformed or negative numeric inputs rather than propagating invalid calculations', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 'bad', impressions: -2, clicks: 3 }],
      [],
      [],
      [],
    );

    expect(rows[0].spend).toBe(0);
    expect(rows[0].impressions).toBe(0);
    expect(rows[0].clicks).toBe(3);
    expect(rows[0].cac).toBeNull();
    expect(rows[0].roas).toBeNull();
  });
});
