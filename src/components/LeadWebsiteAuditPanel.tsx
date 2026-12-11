import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import type { Lead } from '../types';

interface PageSpeedStrategy {
  strategy: 'mobile' | 'desktop';
  performanceScore: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  bestPracticesScore: number | null;
  metrics?: {
    largestContentfulPaintMs?: number | null;
    cumulativeLayoutShift?: number | null;
    interactionToNextPaintMs?: number | null;
    firstContentfulPaintMs?: number | null;
    totalBlockingTimeMs?: number | null;
    speedIndexMs?: number | null;
  };
  opportunities?: string[];
}
interface PageSpeedAudit {
  status: 'measured' | 'partial' | 'unavailable';
  source: string;
  mobile: PageSpeedStrategy | null;
  desktop: PageSpeedStrategy | null;
  measuredAt?: string;
  limitations?: string[];
}
interface SavedPageAudit {
  url?: string;
  finalUrl?: string;
  statusCode?: number;
  title?: string | null;
  metaDescription?: string | null;
  technicalSeoScore?: number | null;
  issues?: string[];
  limitations?: string[];
  measuredAt?: string;
  pageSpeed?: PageSpeedAudit;
  pagesCrawled?: number;
}
interface WebsiteAuditReport {
  targetUrl: string;
  statusCode?: number | null;
  sslStatus: 'secured' | 'missing' | 'unknown';
  dnsResolved: boolean;
  httpReachable: boolean;
  httpStatus: number | null;
  mobileSpeedScore: number | null;
  desktopSpeedScore: number | null;
  seoHealthScore: number | null;
  seoScoreSource: string;
  pageSpeedAudit: PageSpeedAudit | null;
  technicalSeoStatus: string;
  technicalSeoAudit: SavedPageAudit | null;
  measurementStatus: string;
  measurementSource: string;
  measurementLimitations: string[];
  pageSpeedStatus: string;
  identifiedVulnerabilities: string[];
  recommendedFixes: string[];
  generatedAt: string;
}
interface LeadWebsiteAuditPanelProps {
  lead: Lead;
  token: string;
  onRefresh: () => void;
}
function scoreLabel(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}/100` : 'Not measured';
}
function formatMetric(value: number | null | undefined, suffix: string): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value * 10) / 10}${suffix}` : 'Not measured';
}
function StrategyCard({ label, strategy }: { label: string; strategy: PageSpeedStrategy | null }) {
  if (!strategy) {
    return (
      <div className="rounded-sm border border-border-dark/60 bg-bg-base p-3 space-y-1">
        <p className="text-[10px] uppercase tracking-wider text-text-secondary">{label}</p>
        <p className="text-xs text-text-tertiary">PageSpeed data not measured</p>
      </div>
    );
  }
  return (
    <div className="rounded-sm border border-border-dark/60 bg-bg-base p-3 space-y-2" data-testid={`pagespeed-${label.toLowerCase()}`}>
      <p className="text-[10px] uppercase tracking-wider text-text-secondary">{label} · Lighthouse</p>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><span className="text-text-tertiary">Performance</span><p className="font-bold text-text-primary">{scoreLabel(strategy.performanceScore)}</p></div>
        <div><span className="text-text-tertiary">Accessibility</span><p className="font-bold text-text-primary">{scoreLabel(strategy.accessibilityScore)}</p></div>
        <div><span className="text-text-tertiary">SEO</span><p className="font-bold text-text-primary">{scoreLabel(strategy.seoScore)}</p></div>
        <div><span className="text-text-tertiary">Best practices</span><p className="font-bold text-text-primary">{scoreLabel(strategy.bestPracticesScore)}</p></div>
      </div>
      {strategy.metrics && (
        <div className="border-t border-border-dark/50 pt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
          <span className="text-text-tertiary">LCP: {formatMetric(strategy.metrics.largestContentfulPaintMs, ' ms')}</span>
          <span className="text-text-tertiary">FCP: {formatMetric(strategy.metrics.firstContentfulPaintMs, ' ms')}</span>
          <span className="text-text-tertiary">CLS: {formatMetric(strategy.metrics.cumulativeLayoutShift, '')}</span>
          <span className="text-text-tertiary">INP: {formatMetric(strategy.metrics.interactionToNextPaintMs, ' ms')}</span>
        </div>
      )}
      {!!strategy.opportunities?.length && (
        <details className="text-[10px]">
          <summary className="cursor-pointer text-text-secondary">Lighthouse opportunities ({strategy.opportunities.length})</summary>
          <ul className="list-disc pl-4 pt-2 space-y-1 text-text-tertiary">
            {strategy.opportunities.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

export default function LeadWebsiteAuditPanel({ lead, token, onRefresh }: LeadWebsiteAuditPanelProps) {
  const [report, setReport] = useState<WebsiteAuditReport | null>(null);
  const [savedAudit, setSavedAudit] = useState<SavedPageAudit | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReport(null);
    setError(null);
    const evidence = lead.groundingEvidence as (Lead['groundingEvidence'] & { websiteTechnicalAudit?: SavedPageAudit }) | undefined;
    setSavedAudit(evidence?.websiteTechnicalAudit || null);
  }, [lead.id]);

  useEffect(() => {
    const evidence = lead.groundingEvidence as (Lead['groundingEvidence'] & { websiteTechnicalAudit?: SavedPageAudit }) | undefined;
    if (evidence?.websiteTechnicalAudit) setSavedAudit(evidence.websiteTechnicalAudit);
  }, [lead.id, lead.groundingEvidence?.websiteTechnicalAudit]);

  const runAudit = async () => {
    if (!lead.websiteUrl || loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch('/api/audit/website', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          leadId: lead.id,
          url: lead.websiteUrl,
          businessName: lead.businessName,
          city: lead.city,
          niche: lead.serviceType
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(typeof data?.error === 'string' ? data.error : 'The website audit could not be completed.');
      }
      setReport(data as WebsiteAuditReport);
      setSavedAudit(data.technicalSeoAudit || null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The website audit could not be completed.');
    } finally {
      setLoading(false);
    }
  };

  const activeSavedAudit = report?.technicalSeoAudit || savedAudit;
  const pageSpeed = report?.pageSpeedAudit || activeSavedAudit?.pageSpeed || null;
  const generatedAt = report?.generatedAt || activeSavedAudit?.measuredAt || null;

  return (
    <div className="space-y-3" data-testid="lead-website-audit">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[10px] font-mono uppercase tracking-widest text-text-dim font-bold">Website & SEO audit</h3>
          <p className="mt-1 text-[11px] text-text-tertiary">Measured website evidence for this prospect. No rankings or revenue impact are inferred.</p>
        </div>
        <button
          type="button"
          onClick={runAudit}
          disabled={!lead.websiteUrl || loading}
          className="inline-flex items-center gap-2 rounded-sm border border-brand/40 bg-brand/10 px-3 py-2 text-xs font-mono font-bold text-brand hover:bg-brand/15 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Run website audit"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {loading ? 'Measuring…' : 'Run website audit'}
        </button>
      </div>

      <div className="rounded-sm border border-border-dark/60 bg-card-inner p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a href={lead.websiteUrl} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-bold text-brand hover:underline">{lead.websiteUrl}</a>
          {report ? (
            <span className="rounded-sm border border-brand/30 bg-brand/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-brand">
              {report.measurementStatus.replace(/_/g, ' ')}
            </span>
          ) : activeSavedAudit ? (
            <span className="rounded-sm border border-border-dark px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-text-secondary">Saved page inspection</span>
          ) : (
            <span className="rounded-sm border border-border-dark px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-text-tertiary">Not audited yet</span>
          )}
        </div>

        {error && (
          <div role="alert" className="flex gap-2 rounded-sm border border-rose-500/30 bg-rose-500/10 p-2 text-xs text-rose-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
          </div>
        )}
        {!lead.websiteUrl && <p className="text-xs text-text-tertiary">No website URL is attached to this prospect.</p>}

        {report && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-sm bg-bg-base p-2"><span className="text-text-tertiary">DNS</span><p className={report.dnsResolved ? 'text-emerald-400 font-bold' : 'text-rose-300 font-bold'}>{report.dnsResolved ? 'Resolved' : 'Not resolved'}</p></div>
            <div className="rounded-sm bg-bg-base p-2"><span className="text-text-tertiary">HTTP</span><p className={report.httpReachable ? 'text-emerald-400 font-bold' : 'text-rose-300 font-bold'}>{report.httpReachable ? `Reachable · ${report.httpStatus ?? 'status unknown'}` : 'Not reachable'}</p></div>
            <div className="rounded-sm bg-bg-base p-2"><span className="text-text-tertiary">TLS / HTTPS</span><p className="font-bold text-text-primary">{report.sslStatus === 'secured' ? 'Confirmed' : report.sslStatus === 'missing' ? 'Not confirmed' : 'Unknown'}</p></div>
            <div className="rounded-sm bg-bg-base p-2"><span className="text-text-tertiary">Technical SEO</span><p className="font-bold text-text-primary">{scoreLabel(report.seoHealthScore)} <span className="font-normal text-text-tertiary">· {report.seoScoreSource.replace(/_/g, ' ')}</span></p></div>
          </div>
        )}

        {activeSavedAudit && (
          <div className="space-y-2 border-t border-border-dark/50 pt-3">
            <div className="flex items-center gap-2 text-xs text-text-secondary">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Page inspection · HTTP {activeSavedAudit.statusCode ?? 'unknown'} · {activeSavedAudit.pagesCrawled ?? 1} page(s)</span>
            </div>
            {activeSavedAudit.title && <p className="text-xs text-text-primary">Title: {activeSavedAudit.title}</p>}
            {activeSavedAudit.metaDescription && <p className="text-[11px] text-text-secondary">Meta description: {activeSavedAudit.metaDescription}</p>}
            {typeof activeSavedAudit.technicalSeoScore === 'number' && <p className="text-xs text-text-primary">Homepage technical SEO checks: <strong>{activeSavedAudit.technicalSeoScore}/100</strong></p>}
            {!!activeSavedAudit.issues?.length && (
              <ul className="list-disc pl-4 text-[11px] text-amber-200 space-y-1">{activeSavedAudit.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
            )}
          </div>
        )}

        {pageSpeed && (
          <div className="space-y-2 border-t border-border-dark/50 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-text-secondary">Google PageSpeed Insights / Lighthouse</p>
              <span className="text-[10px] text-text-tertiary">{pageSpeed.status}</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <StrategyCard label="Mobile" strategy={pageSpeed.mobile} />
              <StrategyCard label="Desktop" strategy={pageSpeed.desktop} />
            </div>
            {pageSpeed.status === 'unavailable' && (
              <p className="text-[11px] text-text-tertiary">PageSpeed was unavailable. No performance or accessibility score was generated.</p>
            )}
          </div>
        )}

        {report && (
          <>
            {!!report.identifiedVulnerabilities.length && (
              <div className="border-t border-border-dark/50 pt-3 space-y-2">
                <p className="text-xs font-bold text-text-secondary">Observed issues</p>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-amber-200">
                  {report.identifiedVulnerabilities.map((item, index) => <li key={index}>{item}</li>)}
                </ul>
              </div>
            )}
            {!!report.recommendedFixes.length && (
              <div className="border-t border-border-dark/50 pt-3 space-y-2">
                <p className="text-xs font-bold text-text-secondary">Suggested fixes</p>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-text-secondary">
                  {report.recommendedFixes.map((item, index) => <li key={index}>{item}</li>)}
                </ul>
              </div>
            )}
            {!!report.measurementLimitations.length && (
              <div className="border-t border-border-dark/50 pt-3 space-y-2">
                <p className="flex items-center gap-2 text-xs font-bold text-text-secondary"><Info className="h-3.5 w-3.5" /> Measurement limitations</p>
                <ul className="list-disc pl-4 space-y-1 text-[10px] text-text-tertiary">
                  {report.measurementLimitations.map((item, index) => <li key={index}>{item}</li>)}
                </ul>
              </div>
            )}
          </>
        )}

        {generatedAt && <p className="border-t border-border-dark/50 pt-2 text-[10px] text-text-tertiary">Measured {new Date(generatedAt).toLocaleString()}</p>}
        {!report && !activeSavedAudit && <p className="text-[11px] text-text-tertiary">Run an audit to measure DNS, HTTP/TLS, the homepage and PageSpeed where the provider is available.</p>}
        {report && (
          <div className="flex items-start gap-2 border-t border-border-dark/50 pt-2 text-[10px] text-text-tertiary">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            One bounded audit run; no search rankings, traffic, form submissions or revenue impact are measured.
          </div>
        )}
      </div>
    </div>
  );
}
