import React, { useState, useEffect } from 'react';
import { 
  DollarSign, 
  TrendingUp, 
  ShieldCheck, 
  Users, 
  Layers, 
  ArrowUpRight, 
  ArrowDownRight, 
  Calendar, 
  Zap, 
  PieChart as PieChartIcon, 
  BarChart3, 
  Activity, 
  CheckCircle2, 
  Percent, 
  Clock, 
  RefreshCw,
  Award,
  Sparkles
} from 'lucide-react';
import { FinancialSnapshot } from '../types';
import { useBusinessContext } from '../context/BusinessContext';
import { safeFetchJson } from '../lib/apiHelper';
import { openHalAssistantWithContext } from '../lib/halAssistantContext';

interface FinancialsPanelProps {
  token: string;
}

export default function FinancialsPanel({ token }: FinancialsPanelProps) {
  const { workspaceConfig } = useBusinessContext();
  const [data, setData] = useState<FinancialSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [forecastHorizon, setForecastHorizon] = useState<'6m' | '12m'>('12m');

  const fetchFinancials = async () => {
    const authToken = token || localStorage.getItem('halbiz_auth_token') || '';
    if (!authToken) {
      setLoading(false);
      setErrorMsg('Authentication token required. Please sign in.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const json = await safeFetchJson('/api/financials/overview', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      setData(json);
    } catch (err: any) {
      console.error('Failed to fetch financial metrics:', err);
      setErrorMsg(err.message || 'Network error fetching financials.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFinancials();
  }, [token]);

  if (loading) {
    return (
      <div className="p-12 text-center text-text-dim font-mono text-xs flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-brand" />
        <span>Calculating financial metrics and cohort valuations...</span>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="p-8 bg-bg-raised border border-border-dim rounded-sm text-center space-y-4 max-w-lg mx-auto mt-12 font-mono">
        <div className="text-red-400 text-xs font-bold uppercase">Financial Intelligence Error</div>
        <p className="text-xs text-text-secondary">{errorMsg || 'Unable to load financial metrics.'}</p>
        <button
          onClick={fetchFinancials}
          className="px-4 py-2 bg-brand text-black rounded-sm font-bold text-xs uppercase tracking-wider hover:bg-brand/90 transition-colors cursor-pointer"
        >
          Retry Loading Financials
        </button>
      </div>
    );
  }

  const maxMrr = Math.max(...(data.mrrHistory || []).map(m => m.mrr), 1);
  const selectedProjection = forecastHorizon === '12m' ? data.projectedMrr12Months : data.projectedMrr6Months;
  const ltvCacStatus = data.ltvToCacRatio == null ? 'Insufficient data' : data.ltvToCacRatio >= 3 ? 'Healthy' : data.ltvToCacRatio >= 1 ? 'Needs review' : 'Below 1.0x';

  return (
    <div className="space-y-6">
      
      {/* HEADER */}
      <div className="border-b border-border-dim/60 pb-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-text-primary mt-1">Financials</h2>
          <p className="text-xs text-text-secondary max-w-2xl mt-0.5">
            Contract-based MRR and annualized run-rate from active client retainers. Unit economics and forecasts appear when supporting historical data is available.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={() => openHalAssistantWithContext({
              title: 'Financial position review',
              source: 'money',
              prompt: [
                'Review this financial snapshot for the business owner. Explain what the recorded metrics show, what cannot be concluded, and which verified figures or records would improve the analysis.',
                'Do not create invoices, record receipts, void invoices, initiate payments, change budgets or post accounting entries. This is an analysis-only request.',
                'Currency for the provided revenue metrics is USD.',
                `Current MRR: ${data.currentMrrUsd}`,
                `ARR: ${data.arrUsd}`,
                `Active clients: ${data.activeClientCount}`,
                `Average contract length months: ${data.averageContractLengthMonths ?? 'not available'}`,
                `Average client LTV USD: ${data.averageLtvUsd ?? 'not available'}`,
                `Blended CAC USD: ${data.blendedCacUsd ?? 'not available'}`,
                `LTV:CAC ratio: ${data.ltvToCacRatio ?? 'not available'}`,
                `Churn rate percent: ${data.churnRatePercent ?? 'not available'}`,
                `Cash runway months: ${data.cashRunwayMonths ?? 'not available'}`,
                `6-month projected MRR: ${data.projectedMrr6Months ?? 'not available'}`,
                `12-month projected MRR: ${data.projectedMrr12Months ?? 'not available'}`,
                'Retainer tiers: ' + JSON.stringify(data.tierDistribution.slice(0, 12)),
                'Recent MRR history: ' + JSON.stringify(data.mrrHistory.slice(-12)),
              ].join('\\n'),
            })}
            className="px-3 py-1.5 bg-accent/10 border border-accent/40 hover:bg-accent/15 text-accent rounded-sm font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3 h-3" /> Ask HAL
          </button>
          <button
            onClick={fetchFinancials}
            className="px-3 py-1.5 bg-bg-raised border border-border-dim hover:border-brand text-text-primary rounded-sm font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3 text-brand" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* CORE CAPITALIZATION KPI HERO (4 TILES) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* CURRENT MRR */}
        <div className="p-4 bg-bg-raised border border-border-dim rounded-sm space-y-2">
          <div className="flex items-center justify-between text-text-dim text-[10px] font-mono uppercase font-bold">
            <span>Monthly Recurring (MRR)</span>
            <DollarSign className="w-3.5 h-3.5 text-brand" />
          </div>
          <div className="text-2xl font-bold text-text-primary">
            ${data.currentMrrUsd.toLocaleString()}
          </div>
          <div className="flex items-center gap-1 text-[10px] font-mono text-text-secondary font-bold">
            <Activity className="w-3 h-3" />
            <span>Contract run-rate from active retainers</span>
          </div>
        </div>

        {/* ANNUAL RUN RATE */}
        <div className="p-4 bg-bg-raised border border-border-dim rounded-sm space-y-2">
          <div className="flex items-center justify-between text-text-dim text-[10px] font-mono uppercase font-bold">
            <span>Annualized Contract Run-Rate</span>
            <Activity className="w-3.5 h-3.5 text-brand" />
          </div>
          <div className="text-2xl font-bold text-text-primary">
            ${data.arrUsd.toLocaleString()}
          </div>
          <div className="text-[10px] font-mono text-text-dim">
            Across {data.activeClientCount} active retainers
          </div>
        </div>

        {/* LTV : CAC RATIO */}
        <div className="p-4 bg-bg-raised border border-border-dim rounded-sm space-y-2">
          <div className="flex items-center justify-between text-text-dim text-[10px] font-mono uppercase font-bold">
            <span>LTV : CAC Efficiency</span>
            <ShieldCheck className="w-3.5 h-3.5 text-brand" />
          </div>
          <div className="text-2xl font-bold text-brand">
            {data.ltvToCacRatio == null ? '—' : `${data.ltvToCacRatio}x`}
          </div>
          <div className="text-[10px] font-mono text-text-secondary font-bold flex items-center gap-1">
            <Activity className="w-3 h-3" />
            <span>{ltvCacStatus}{data.blendedCacUsd == null ? ' · CAC unavailable' : ` (CAC: ${data.blendedCacUsd.toLocaleString()})`}</span>
          </div>
        </div>

        {/* AVERAGE LTV & CHURN */}
        <div className="p-4 bg-bg-raised border border-border-dim rounded-sm space-y-2">
          <div className="flex items-center justify-between text-text-dim text-[10px] font-mono uppercase font-bold">
            <span>Average Client LTV</span>
            <Award className="w-3.5 h-3.5 text-brand" />
          </div>
          <div className="text-2xl font-bold text-text-primary">
            {data.averageLtvUsd == null ? '—' : `${data.averageLtvUsd.toLocaleString()}`}
          </div>
          <div className="text-[10px] font-mono text-text-secondary">
            {data.averageContractLengthMonths == null || data.churnRatePercent == null ? 'Contract duration and churn history unavailable' : `${data.averageContractLengthMonths} mo avg retention • ${data.churnRatePercent}% churn`}
          </div>
        </div>

      </div>

      {/* DUAL SECTION: MRR TRAJECTORY CHART (LEFT) & RETAINER TIER DISTRIBUTION (RIGHT) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* MRR HISTORICAL & PROJECTION ENGINE (8 COLS) */}
        <div className="lg:col-span-8 bg-bg-raised border border-border-dim rounded-sm p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-dim/60 pb-3">
            <div>
              <h3 className="text-sm font-mono font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-brand" />
                <span>MRR History & Forecast Readiness</span>
              </h3>
              <span className="text-[10px] font-mono text-text-dim mt-0.5 block">
                Dated MRR snapshots and validated forecast inputs will appear when recorded data is available.
              </span>
            </div>

            {/* HORIZON SELECTOR */}
            <div className="flex items-center gap-1 bg-bg-dark border border-border-dim p-0.5 rounded-sm font-mono text-[10px]">
              <button
                onClick={() => setForecastHorizon('6m')}
                className={`px-2 py-0.5 rounded-xs font-bold uppercase transition-colors ${
                  forecastHorizon === '6m' ? 'bg-brand text-black' : 'text-text-dim hover:text-text-primary'
                }`}
              >
                6-Month Outlook
              </button>
              <button
                onClick={() => setForecastHorizon('12m')}
                className={`px-2 py-0.5 rounded-xs font-bold uppercase transition-colors ${
                  forecastHorizon === '12m' ? 'bg-brand text-black' : 'text-text-dim hover:text-text-primary'
                }`}
              >
                12-Month Outlook
              </button>
            </div>
          </div>

          {/* HISTORICAL BAR CHART */}
          <div className="space-y-2 pt-2">
            <span className="text-[10px] font-mono text-text-dim uppercase font-bold block">
              Historical MRR snapshots
            </span>

            <div className="h-40 flex items-end justify-between gap-3 pt-6 px-2 border-b border-border-dim/60 pb-2">
              {data.mrrHistory.length === 0 ? (
                <div className="w-full py-12 text-center text-xs text-text-dim">Historical MRR snapshots are not available yet.</div>
              ) : data.mrrHistory.map((item) => {
                const heightPct = Math.round((item.mrr / maxMrr) * 100);
                return (
                  <div key={item.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <div className="text-[9px] font-mono text-text-dim opacity-0 group-hover:opacity-100 transition-opacity">
                      ${(item.mrr / 1000).toFixed(1)}k
                    </div>
                    <div 
                      className="w-full bg-brand/30 border border-brand/60 rounded-xs group-hover:bg-brand group-hover:border-brand transition-all cursor-pointer"
                      style={{ height: `${Math.max(12, heightPct)}%` }}
                    />
                    <span className="text-[10px] font-mono text-text-secondary font-bold uppercase">
                      {item.month}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* PROJECTION BENCHMARK CALLOUT */}
          <div className="p-4 bg-bg-dark border border-border-dim rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 font-mono">
            <div>
              <span className="text-[10px] text-brand uppercase font-bold block">Forecast Readiness</span>
              <div className="text-sm font-bold text-text-primary mt-0.5">
                {selectedProjection == null ? 'Forecast unavailable' : `Target MRR at ${forecastHorizon === '12m' ? 'Month 12' : 'Month 6'}:`}{' '}
                <span className="text-brand">
                  {selectedProjection == null ? '—' : `${selectedProjection.toLocaleString()}`}
                </span>
              </div>
              <p className="text-[11px] text-text-dim mt-0.5 font-sans">
                A forecast will appear when HAL has verified dated revenue, conversion, and churn history.
              </p>
            </div>

            <div className="shrink-0 text-right">
              <span className="text-[10px] text-text-dim uppercase block font-bold">Annualized Target</span>
              <span className="text-lg font-bold text-positive">
                {selectedProjection == null ? '—' : `${(selectedProjection * 12).toLocaleString()}`}
              </span>
            </div>
          </div>

        </div>

        {/* RETAINER TIER DISTRIBUTION & BREAKDOWN (4 COLS) */}
        <div className="lg:col-span-4 bg-bg-raised border border-border-dim rounded-sm p-5 space-y-4">
          <div className="border-b border-border-dim/60 pb-3">
            <h3 className="text-sm font-mono font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-brand" />
              <span>Retainer Tier Allocation</span>
            </h3>
            <span className="text-[10px] font-mono text-text-dim mt-0.5 block">
              Package distribution across active retainers
            </span>
          </div>

          <div className="space-y-3">
            {data.tierDistribution.map((tierItem) => {
              const tierRevenuePct = data.currentMrrUsd > 0 
                ? Math.round((tierItem.totalRevenue / data.currentMrrUsd) * 100) 
                : 0;

              return (
                <div key={tierItem.tier} className="p-3 bg-bg-dark border border-border-dim rounded-sm space-y-2 font-mono">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-text-primary">{tierItem.tier} Package</span>
                    <span className="text-brand font-bold">${tierItem.totalRevenue.toLocaleString()}/mo</span>
                  </div>

                  <div className="w-full h-1.5 bg-bg-base rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-brand rounded-full"
                      style={{ width: `${tierRevenuePct}%` }}
                    />
                  </div>

                  <div className="flex justify-between text-[10px] text-text-dim">
                    <span>{tierItem.count} Retainer{tierItem.count === 1 ? '' : 's'}</span>
                    <span>{tierRevenuePct}% of Total MRR</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* UNIT ECONOMICS SUMMARY TABLE */}
          <div className="pt-3 border-t border-border-dim/60 space-y-2 font-mono text-xs">
            <span className="text-[10px] text-text-dim uppercase font-bold block">Cohort Unit Economics</span>
            <div className="flex justify-between text-[11px] py-1 border-b border-border-dim/40">
              <span className="text-text-secondary">Blended CAC:</span>
              <span className="text-text-primary font-bold">{data.blendedCacUsd == null ? '—' : `${data.blendedCacUsd.toLocaleString()}`}</span>
            </div>
            <div className="flex justify-between text-[11px] py-1 border-b border-border-dim/40">
              <span className="text-text-secondary">Payback Period:</span>
              <span className="text-text-primary font-bold">—</span>
            </div>
            <div className="flex justify-between text-[11px] py-1">
              <span className="text-text-secondary">Operating Runway:</span>
              <span className="text-text-primary font-bold">{data.cashRunwayMonths == null ? '—' : `${data.cashRunwayMonths} Months`}</span>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
