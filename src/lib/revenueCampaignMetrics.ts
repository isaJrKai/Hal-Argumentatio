export interface CampaignPerformanceInput {
  campaignName: string;
  cost: number | string | null;
  impressions: number | string | null;
  clicks: number | string | null;
  currencyCode?: string | null;
}
export interface CampaignLeadInput { id: string; status: string; }
export interface CampaignAttributionInput { leadId: string; utmCampaign?: string | null; }
export interface CampaignRevenueInput { leadId?: string | null; amountUsd: number | string | null; }

export interface CampaignPerformanceResult {
  campaign: string; spend: number | null; currencyCode: string | null;
  impressions: number; clicks: number; leads: number; qualified: number;
  sal: number; customers: number; revenueUsd: number; cac: number | null; roas: number | null;
}
export interface CampaignAttributionSummary {
  totalSpend: number | null; spendCurrencyCode: string | null;
  totalAttributedLeads: number; totalAttributedQualified: number; totalAttributedSal: number;
  totalAttributedCustomers: number; totalAttributedRevenueUsd: number;
  costPerLead: number | null; costPerQualifiedLead: number | null; costPerSal: number | null;
  cac: number | null; roas: number | null; attributedLeadIds: Set<string>;
  leadsWithoutUnambiguousCampaign: number; leadsWithAmbiguousCampaign: number;
}

function finiteNonNegative(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
}
function normalizedCurrency(value: string | null | undefined): string | null {
  const code = String(value || '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}
function campaignKey(value: string): string { return value.trim().toLocaleLowerCase(); }

export function getUnambiguousCampaignByLead(attributions: CampaignAttributionInput[]): Map<string, string> {
  const namesByLead = new Map<string, Set<string>>();
  for (const item of attributions) {
    const leadId = String(item.leadId || '').trim();
    const campaign = typeof item.utmCampaign === 'string' ? item.utmCampaign.trim() : '';
    if (!leadId || !campaign) continue;
    const names = namesByLead.get(leadId) ?? new Set<string>();
    names.add(campaign);
    namesByLead.set(leadId, names);
  }
  const result = new Map<string, string>();
  for (const [leadId, names] of namesByLead) {
    if (names.size === 1) result.set(leadId, names.values().next().value as string);
  }
  return result;
}

/** Uses one unambiguous UTM campaign matched to imported performance; never invents a default campaign. */
export function buildCampaignPerformanceRows(
  performance: CampaignPerformanceInput[],
  leads: CampaignLeadInput[],
  attributions: CampaignAttributionInput[],
  revenues: CampaignRevenueInput[],
): CampaignPerformanceResult[] {
  type MutableRow = {
    rawSpend: number; currencies: Set<string>; hasUnknownCurrency: boolean;
    impressions: number; clicks: number; leads: number; qualified: number;
    sal: number; customers: number; revenueUsd: number;
  };
  const rows = new Map<string, MutableRow>();
  const labels = new Map<string, string>();
  const ensure = (name: string) => {
    const key = campaignKey(name);
    let row = rows.get(key);
    if (!row) {
      row = { rawSpend: 0, currencies: new Set(), hasUnknownCurrency: false, impressions: 0, clicks: 0, leads: 0, qualified: 0, sal: 0, customers: 0, revenueUsd: 0 };
      rows.set(key, row); labels.set(key, name.trim());
    }
    return row;
  };
  for (const item of performance) {
    const name = typeof item.campaignName === 'string' ? item.campaignName.trim() : '';
    if (!name) continue;
    const row = ensure(name);
    row.rawSpend += finiteNonNegative(item.cost);
    row.impressions += finiteNonNegative(item.impressions);
    row.clicks += finiteNonNegative(item.clicks);
    const currency = normalizedCurrency(item.currencyCode);
    if (currency) row.currencies.add(currency); else row.hasUnknownCurrency = true;
  }
  const campaignByLead = getUnambiguousCampaignByLead(attributions);
  const performanceCampaigns = new Set(rows.keys());
  const matched = new Map<string, string>();
  for (const [leadId, campaign] of campaignByLead) {
    const key = campaignKey(campaign);
    if (performanceCampaigns.has(key)) matched.set(leadId, key);
  }
  for (const lead of leads) {
    const key = matched.get(lead.id);
    if (!key) continue;
    const row = rows.get(key)!;
    row.leads += 1;
    const status = String(lead.status || '').toLowerCase();
    if (['qualified', 'sal', 'customer', 'closed_won'].includes(status)) row.qualified += 1;
    if (['sal', 'customer', 'closed_won'].includes(status)) row.sal += 1;
    if (['customer', 'closed_won'].includes(status)) row.customers += 1;
  }
  for (const revenue of revenues) {
    const key = matched.get(String(revenue.leadId || '').trim());
    if (key) rows.get(key)!.revenueUsd += finiteNonNegative(revenue.amountUsd);
  }
  return Array.from(rows.entries()).map(([key, row]) => {
    const currencyCode = !row.hasUnknownCurrency && row.currencies.size === 1 ? Array.from(row.currencies)[0] : null;
    const spend = currencyCode ? Number(row.rawSpend.toFixed(2)) : null;
    return {
      campaign: labels.get(key) || key, spend, currencyCode,
      impressions: row.impressions, clicks: row.clicks, leads: row.leads,
      qualified: row.qualified, sal: row.sal, customers: row.customers,
      revenueUsd: Number(row.revenueUsd.toFixed(2)),
      cac: currencyCode && spend !== null && spend > 0 && row.customers > 0 ? Number((spend / row.customers).toFixed(2)) : null,
      roas: currencyCode === 'USD' && spend !== null && spend > 0 && row.revenueUsd > 0 ? Number((row.revenueUsd / spend).toFixed(4)) : null,
    };
  });
}

/** Only matched, unambiguous campaign leads enter the funnel and financial denominators. */
export function buildCampaignAttributionSummary(
  performance: CampaignPerformanceInput[],
  leads: CampaignLeadInput[],
  attributions: CampaignAttributionInput[],
  revenues: CampaignRevenueInput[],
): CampaignAttributionSummary {
  const campaignByLead = getUnambiguousCampaignByLead(attributions);
  const performanceCampaigns = new Set(performance.map(row => campaignKey(row.campaignName || '')).filter(Boolean));
  const matched = new Map<string, string>();
  for (const [leadId, campaign] of campaignByLead) {
    const key = campaignKey(campaign);
    if (performanceCampaigns.has(key)) matched.set(leadId, key);
  }
  const attributedLeadIds = new Set(matched.keys());
  const attributed = leads.filter(lead => attributedLeadIds.has(lead.id));
  const qualified = attributed.filter(lead => ['qualified', 'sal', 'customer', 'closed_won'].includes(String(lead.status || '').toLowerCase())).length;
  const sal = attributed.filter(lead => ['sal', 'customer', 'closed_won'].includes(String(lead.status || '').toLowerCase())).length;
  const customers = attributed.filter(lead => ['customer', 'closed_won'].includes(String(lead.status || '').toLowerCase())).length;
  const revenueUsd = revenues.reduce((sum, row) => matched.has(String(row.leadId || '').trim()) ? sum + finiteNonNegative(row.amountUsd) : sum, 0);

  const currencies = new Set<string>();
  let unknownCurrency = false;
  let rawSpend = 0;
  for (const row of performance) {
    rawSpend += finiteNonNegative(row.cost);
    const currency = normalizedCurrency(row.currencyCode);
    if (currency) currencies.add(currency); else unknownCurrency = true;
  }
  let spendCurrencyCode: string | null = null;
  if (performance.length === 0) spendCurrencyCode = null;
  else if (unknownCurrency) spendCurrencyCode = 'UNKNOWN';
  else if (currencies.size > 1) spendCurrencyCode = 'MIXED';
  else if (currencies.size === 1) spendCurrencyCode = Array.from(currencies)[0];
  const totalSpend = spendCurrencyCode && !['UNKNOWN', 'MIXED'].includes(spendCurrencyCode) ? Number(rawSpend.toFixed(2)) : null;

  return {
    totalSpend, spendCurrencyCode, totalAttributedLeads: attributedLeadIds.size,
    totalAttributedQualified: qualified, totalAttributedSal: sal, totalAttributedCustomers: customers,
    totalAttributedRevenueUsd: Number(revenueUsd.toFixed(2)),
    costPerLead: totalSpend !== null && totalSpend > 0 && attributedLeadIds.size > 0 ? Number((totalSpend / attributedLeadIds.size).toFixed(2)) : null,
    costPerQualifiedLead: totalSpend !== null && totalSpend > 0 && qualified > 0 ? Number((totalSpend / qualified).toFixed(2)) : null,
    costPerSal: totalSpend !== null && totalSpend > 0 && sal > 0 ? Number((totalSpend / sal).toFixed(2)) : null,
    cac: totalSpend !== null && totalSpend > 0 && customers > 0 ? Number((totalSpend / customers).toFixed(2)) : null,
    roas: spendCurrencyCode === 'USD' && totalSpend !== null && totalSpend > 0 && revenueUsd > 0 ? Number((revenueUsd / totalSpend).toFixed(4)) : null,
    attributedLeadIds,
    leadsWithAmbiguousCampaign: leads.filter(lead => {
      const names = new Set(attributions.filter(item => item.leadId === lead.id).map(item => String(item.utmCampaign || '').trim()).filter(Boolean));
      return names.size > 1;
    }).length,
    leadsWithoutUnambiguousCampaign: leads.length - attributedLeadIds.size,
  };
}
