import { describe, expect, it } from 'vitest';
import { buildCampaignAttributionSummary, buildCampaignPerformanceRows } from '../../src/lib/revenueCampaignMetrics';

describe('campaign performance attribution and economics', () => {
  it('calculates campaign CAC and ROAS from USD spend and lead-linked revenue', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Bathroom Reno - Search', cost: 1000, impressions: 20000, clicks: 300, currencyCode: 'USD' }],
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
      currencyCode: 'USD',
      impressions: 20000,
      clicks: 300,
      leads: 2,
      qualified: 2,
      sal: 1,
      customers: 1,
      revenueUsd: 5000,
      cac: 1000,
      roas: 5,
    }]);
  });

  it('excludes leads with multiple distinct campaign attributions instead of choosing arbitrarily', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 500, impressions: 1000, clicks: 50, currencyCode: 'USD' }],
      [{ id: 'lead-1', status: 'closed_won' }],
      [
        { leadId: 'lead-1', utmCampaign: 'Campaign A' },
        { leadId: 'lead-1', utmCampaign: 'Campaign B' },
      ],
      [{ leadId: 'lead-1', amountUsd: 4000 }],
    );
    expect(rows[0]).toMatchObject({ campaign: 'Campaign A', leads: 0, revenueUsd: 0, cac: null, roas: null });
  });

  it('does not create a Default Campaign row for leads without campaign attribution', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 250, impressions: 100, clicks: 10, currencyCode: 'USD' }],
      [{ id: 'lead-unattributed', status: 'closed_won' }],
      [],
      [{ leadId: 'lead-unattributed', amountUsd: 900 }],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].campaign).toBe('Campaign A');
    expect(rows[0].leads).toBe(0);
    expect(rows[0].revenueUsd).toBe(0);
    expect(rows[0].roas).toBeNull();
  });

  it('withholds USD ROAS when ad spend is in another currency', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 1200, impressions: 100, clicks: 10, currencyCode: 'CAD' }],
      [{ id: 'lead-1', status: 'closed_won' }],
      [{ leadId: 'lead-1', utmCampaign: 'Campaign A' }],
      [{ leadId: 'lead-1', amountUsd: 4000 }],
    );
    expect(rows[0].spend).toBe(1200);
    expect(rows[0].currencyCode).toBe('CAD');
    expect(rows[0].cac).toBe(1200);
    expect(rows[0].roas).toBeNull();
  });

  it('withholds spend and cost ratios when the source currency is missing or mixed', () => {
    const unknown = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 100, impressions: 100, clicks: 10, currencyCode: null }],
      [{ id: 'lead-1', status: 'closed_won' }],
      [{ leadId: 'lead-1', utmCampaign: 'Campaign A' }],
      [{ leadId: 'lead-1', amountUsd: 1000 }],
    );
    expect(unknown[0].spend).toBeNull();
    expect(unknown[0].cac).toBeNull();
    expect(unknown[0].roas).toBeNull();

    const mixed = buildCampaignPerformanceRows(
      [
        { campaignName: 'Campaign A', cost: 100, impressions: 100, clicks: 10, currencyCode: 'USD' },
        { campaignName: 'Campaign A', cost: 100, impressions: 100, clicks: 10, currencyCode: 'CAD' },
      ],
      [], [], [],
    );
    expect(mixed[0].spend).toBeNull();
    expect(mixed[0].currencyCode).toBeNull();
  });

  it('keeps CAC and ROAS unavailable when spend or recorded revenue is missing', () => {
    const rows = buildCampaignPerformanceRows(
      [{ campaignName: 'Campaign A', cost: 0, impressions: 100, clicks: 10, currencyCode: 'USD' }],
      [{ id: 'lead-1', status: 'closed_won' }],
      [{ leadId: 'lead-1', utmCampaign: 'Campaign A' }],
      [],
    );
    expect(rows[0].cac).toBeNull();
    expect(rows[0].roas).toBeNull();
  });
});

describe('campaign attribution summary', () => {
  it('uses only unique lead attribution whose campaign exists in imported performance', () => {
    const summary = buildCampaignAttributionSummary(
      [
        { campaignName: 'Campaign A', cost: 1000, impressions: 100, clicks: 10, currencyCode: 'USD' },
        { campaignName: 'Campaign B', cost: 500, impressions: 80, clicks: 8, currencyCode: 'USD' },
      ],
      [
        { id: 'a', status: 'closed_won' },
        { id: 'b', status: 'qualified' },
        { id: 'ambiguous', status: 'closed_won' },
        { id: 'unmatched', status: 'closed_won' },
      ],
      [
        { leadId: 'a', utmCampaign: 'Campaign A' },
        { leadId: 'b', utmCampaign: 'Campaign B' },
        { leadId: 'ambiguous', utmCampaign: 'Campaign A' },
        { leadId: 'ambiguous', utmCampaign: 'Campaign B' },
        { leadId: 'unmatched', utmCampaign: 'Campaign C' },
      ],
      [
        { leadId: 'a', amountUsd: 5000 },
        { leadId: 'ambiguous', amountUsd: 9000 },
        { leadId: 'unmatched', amountUsd: 2000 },
      ],
    );
    expect(summary.totalSpend).toBe(1500);
    expect(summary.spendCurrencyCode).toBe('USD');
    expect(summary.totalAttributedLeads).toBe(2);
    expect(summary.totalAttributedQualified).toBe(2);
    expect(summary.totalAttributedSal).toBe(1);
    expect(summary.totalAttributedCustomers).toBe(1);
    expect(summary.totalAttributedRevenueUsd).toBe(5000);
    expect(summary.costPerLead).toBe(750);
    expect(summary.costPerQualifiedLead).toBe(750);
    expect(summary.costPerSal).toBe(1500);
    expect(summary.cac).toBe(1500);
    expect(summary.roas).toBe(3.3333);
    expect(summary.leadsWithAmbiguousCampaign).toBe(1);
    expect(summary.leadsWithoutUnambiguousCampaign).toBe(2);
    expect(summary.attributedLeadIds).toEqual(new Set(['a', 'b']));
  });

  it('does not divide USD revenue by mixed or unknown currency spend', () => {
    const mixed = buildCampaignAttributionSummary(
      [
        { campaignName: 'Campaign A', cost: 100, impressions: 10, clicks: 1, currencyCode: 'USD' },
        { campaignName: 'Campaign B', cost: 100, impressions: 10, clicks: 1, currencyCode: 'CAD' },
      ],
      [{ id: 'a', status: 'closed_won' }],
      [{ leadId: 'a', utmCampaign: 'Campaign A' }],
      [{ leadId: 'a', amountUsd: 1000 }],
    );
    expect(mixed.spendCurrencyCode).toBe('MIXED');
    expect(mixed.totalSpend).toBeNull();
    expect(mixed.costPerLead).toBeNull();
    expect(mixed.roas).toBeNull();

    const unknown = buildCampaignAttributionSummary(
      [{ campaignName: 'Campaign A', cost: 100, impressions: 10, clicks: 1, currencyCode: null }],
      [{ id: 'a', status: 'closed_won' }],
      [{ leadId: 'a', utmCampaign: 'Campaign A' }],
      [{ leadId: 'a', amountUsd: 1000 }],
    );
    expect(unknown.spendCurrencyCode).toBe('UNKNOWN');
    expect(unknown.totalSpend).toBeNull();
    expect(unknown.roas).toBeNull();
  });
});
