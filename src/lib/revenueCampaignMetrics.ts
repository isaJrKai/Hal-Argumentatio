export interface CampaignPerformanceInput {
  campaignName: string;
  cost: number | string | null;
  impressions: number | string | null;
  clicks: number | string | null;
}

export interface CampaignLeadInput {
  id: string;
  status: string;
}

export interface CampaignAttributionInput {
  leadId: string;
  utmCampaign?: string | null;
}

export interface CampaignRevenueInput {
  leadId?: string | null;
  amountUsd: number | string | null;
}

export interface CampaignPerformanceResult {
  campaign: string;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  qualified: number;
  sal: number;
  customers: number;
  revenue: number;
  cac: number | null;
  roas: number | null;
}

function finiteNonNegative(value: number | string | null | undefined): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
}

/**
 * Build campaign economics only where attribution can be defended.
 * Multiple distinct UTM campaign names for one lead are ambiguous and excluded.
 * Missing spend or revenue is represented as null, never as a fabricated zero ratio.
 */
export function buildCampaignPerformanceRows(
  performance: CampaignPerformanceInput[],
  leads: CampaignLeadInput[],
  attributions: CampaignAttributionInput[],
  revenues: CampaignRevenueInput[],
): CampaignPerformanceResult[] {
  const campaignMap = new Map<string, Omit<CampaignPerformanceResult, 'campaign' | 'cac' | 'roas'>>();

  const ensureCampaign = (name: string) => {
    let row = campaignMap.get(name);
    if (!row) {
      row = { spend: 0, impressions: 0, clicks: 0, leads: 0, qualified: 0, sal: 0, customers: 0, revenue: 0 };
      campaignMap.set(name, row);
    }
    return row;
  };

  for (const record of performance) {
    const campaign = typeof record.campaignName === 'string' ? record.campaignName.trim() : '';
    if (!campaign) continue;
    const row = ensureCampaign(campaign);
    row.spend += finiteNonNegative(record.cost);
    row.impressions += finiteNonNegative(record.impressions);
    row.clicks += finiteNonNegative(record.clicks);
  }

  const campaignNamesByLead = new Map<string, Set<string>>();
  for (const attribution of attributions) {
    const leadId = String(attribution.leadId || '').trim();
    const campaign = typeof attribution.utmCampaign === 'string' ? attribution.utmCampaign.trim() : '';
    if (!leadId || !campaign) continue;
    const names = campaignNamesByLead.get(leadId) ?? new Set<string>();
    names.add(campaign);
    campaignNamesByLead.set(leadId, names);
  }

  const unambiguousCampaignByLead = new Map<string, string>();
  for (const [leadId, names] of campaignNamesByLead) {
    if (names.size !== 1) continue;
    const campaign = names.values().next().value as string;
    unambiguousCampaignByLead.set(leadId, campaign);
  }

  for (const lead of leads) {
    const campaign = unambiguousCampaignByLead.get(lead.id);
    if (!campaign) continue;
    const row = ensureCampaign(campaign);
    row.leads += 1;
    const status = String(lead.status || '').toLowerCase();
    if (['qualified', 'sal', 'customer', 'closed_won'].includes(status)) row.qualified += 1;
    if (['sal', 'customer', 'closed_won'].includes(status)) row.sal += 1;
    if (['customer', 'closed_won'].includes(status)) row.customers += 1;
  }

  for (const revenue of revenues) {
    const leadId = String(revenue.leadId || '').trim();
    const campaign = unambiguousCampaignByLead.get(leadId);
    if (!campaign) continue;
    ensureCampaign(campaign).revenue += finiteNonNegative(revenue.amountUsd);
  }

  return Array.from(campaignMap.entries()).map(([campaign, data]) => ({
    campaign,
    ...data,
    cac: data.spend > 0 && data.customers > 0
      ? Number((data.spend / data.customers).toFixed(2))
      : null,
    roas: data.spend > 0 && data.revenue > 0
      ? Number((data.revenue / data.spend).toFixed(4))
      : null,
  }));
}
