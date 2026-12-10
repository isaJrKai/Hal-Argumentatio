import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, CheckCircle2, Clock3, Globe2, Play, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';

interface ToolDefinition {
  id: string;
  version: number;
  name: string;
  description: string;
  truthMode: 'measured' | 'computed' | 'drafted';
  capability: string;
  risk: string;
  category: string;
  limits: { timeoutMs: number; maxCostUnits: number };
  cache: { enabled: boolean; ttlSeconds: number };
}

interface EvidenceRecord {
  id: string;
  source: string;
  endpoint: string;
  responseStatus: number | null;
  observedAt: string;
  responseHash: string;
}

interface ClaimValue {
  value: unknown;
  evidenceIds: string[];
  asOf: string;
  isEstimate: boolean;
  method?: string;
}

interface RunResponse {
  status: string;
  output?: Record<string, unknown>;
  evidence?: EvidenceRecord[];
  costUnits?: number;
  execution?: { elapsedMs: number; costUnits: number; evidenceCount: number; truthMode: string };
  reason?: string;
  provider?: string;
  issues?: Array<{ path: string[]; message: string }>;
}

interface ToolRun {
  id: string;
  toolId: string;
  truthMode: string;
  status: string;
  startedAt: string;
  durationMs: number | null;
  costUnits: number;
  evidenceIds: string[];
}

interface ToolsPanelProps { token: string; }

function displayValue(value: unknown): string {
  if (value === null) return 'Not available';
  if (typeof value === 'string') return value.length ? value : 'Empty';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value, null, 2);
}

function titleCase(value: string): string {
  return value.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase());
}

function claimEntries(output: Record<string, unknown> | undefined): Array<[string, ClaimValue]> {
  if (!output) return [];
  return Object.entries(output).filter((entry): entry is [string, ClaimValue] => {
    const value = entry[1];
    return Boolean(value && typeof value === 'object' && 'evidenceIds' in value && 'asOf' in value && 'value' in value);
  });
}

export default function ToolsPanel({ token }: ToolsPanelProps) {
  const [tools, setTools] = useState<ToolDefinition[]>([]);
  const [runs, setRuns] = useState<ToolRun[]>([]);
  const [selectedToolId, setSelectedToolId] = useState('site_audit');
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RunResponse | null>(null);

  const selectedTool = useMemo(
    () => tools.find((tool) => tool.id === selectedToolId) ?? tools[0] ?? null,
    [tools, selectedToolId],
  );
  const measuredClaims = useMemo(() => claimEntries(result?.output), [result]);
  const computedClaims = measuredClaims.filter(([, claim]) => typeof claim.method === 'string');
  const measured = measuredClaims.filter(([, claim]) => typeof claim.method !== 'string');
  const notMeasured = Array.isArray(result?.output?.notMeasured)
    ? (result.output.notMeasured as string[])
    : [];

  const loadData = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const headers = { Authorization: 'Bearer ' + token };
      const responses = await Promise.all([
        fetch('/api/tools', { headers }),
        fetch('/api/tools/runs?limit=8', { headers }),
      ]);
      if (!responses[0].ok) throw new Error('Tool catalogue is temporarily unavailable.');
      const catalog = await responses[0].json() as { tools?: ToolDefinition[] };
      setTools(catalog.tools ?? []);
      if (!(catalog.tools ?? []).some((tool) => tool.id === selectedToolId) && catalog.tools?.[0]) {
        setSelectedToolId(catalog.tools[0].id);
      }
      if (responses[1].ok) {
        const history = await responses[1].json() as { runs?: ToolRun[] };
        setRuns(history.runs ?? []);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load HAL tools.');
    } finally {
      setLoadingCatalog(false);
    }
  }, [token, selectedToolId]);

  useEffect(() => { void loadData(); }, [loadData]);

  const runAudit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedTool || selectedTool.id !== 'site_audit') return;
    const normalizedUrl = url.trim();
    try {
      const parsed = new URL(normalizedUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Enter a public HTTP or HTTPS website address.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid website address.');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch('/api/tools/' + encodeURIComponent(selectedTool.id) + '/run', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
          'Idempotency-Key': window.crypto.randomUUID(),
        },
        body: JSON.stringify({ input: { url: normalizedUrl } }),
      });
      const data = await response.json() as RunResponse;
      if (!response.ok || data.status !== 'ok') {
        const message = data.reason
          ?? data.issues?.map((issue) => issue.message).join(', ')
          ?? (data as unknown as { error?: string }).error
          ?? ('Tool returned ' + (data.status || response.status) + '.');
        throw new Error(message);
      }
      setResult(data);
      const historyResponse = await fetch('/api/tools/runs?limit=8', {
        headers: { Authorization: 'Bearer ' + token },
      });
      if (historyResponse.ok) {
        const history = await historyResponse.json() as { runs?: ToolRun[] };
        setRuns(history.runs ?? []);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Website audit failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6" id="hal-tools">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-text-tertiary">HAL / Evidence tools</p>
          <h1 className="mt-1 text-xl font-semibold text-text-primary">Verified tools</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">
            Each result distinguishes measured facts, calculations and work that could not be verified. Provider failures do not produce substitute findings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loadingCatalog || loading}
          className="inline-flex items-center gap-2 rounded-sm border border-border-dim px-3 py-2 text-xs font-medium text-text-secondary hover:bg-bg-subtle disabled:opacity-50"
        >
          <RefreshCw className={'h-3.5 w-3.5 ' + (loadingCatalog ? 'animate-spin' : '')} />
          Refresh
        </button>
      </header>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(250px,0.85fr)_minmax(0,2fr)]">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">Tool catalogue</h2>
            <span className="text-[10px] tabular-nums text-text-tertiary">{tools.length} available</span>
          </div>
          {tools.map((tool) => (
            <button
              type="button"
              key={tool.id}
              onClick={() => { setSelectedToolId(tool.id); setResult(null); setError(null); }}
              className={'w-full rounded-sm border p-3 text-left transition-colors ' + (selectedTool?.id === tool.id ? 'border-accent/50 bg-accent-dim/20' : 'border-border-dim bg-bg-raised hover:bg-bg-subtle')}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Globe2 className="h-4 w-4 shrink-0 text-text-secondary" />
                  <span className="truncate text-sm font-medium text-text-primary">{tool.name}</span>
                </div>
                <span className="shrink-0 rounded-sm border border-border-dim px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-text-tertiary">{tool.truthMode}</span>
              </div>
              <p className="mt-2 text-xs leading-5 text-text-secondary">{tool.description}</p>
              <p className="mt-2 font-mono text-[10px] text-text-tertiary">{tool.id} · {tool.limits.timeoutMs / 1000}s limit</p>
            </button>
          ))}
          {!loadingCatalog && tools.length === 0 && (
            <p className="rounded-sm border border-border-dim p-4 text-xs text-text-secondary">No tools are currently enabled.</p>
          )}
        </section>

        <section className="min-w-0 space-y-4">
          {selectedTool?.id === 'site_audit' ? (
            <form onSubmit={runAudit} className="rounded-sm border border-border-dim bg-bg-raised p-4 md:p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-text-secondary" />
                <h2 className="text-sm font-semibold text-text-primary">Website technical audit</h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-text-secondary">
                Reads one public page and a small sample of same-origin links. It does not measure search rankings, traffic or backlinks.
              </p>
              <label htmlFor="site-audit-url" className="mt-4 block text-[11px] font-medium uppercase tracking-wider text-text-tertiary">Website address</label>
              <input
                id="site-audit-url"
                type="url"
                required
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com"
                className="mt-2 w-full rounded-sm border border-border-dim bg-bg-base px-3 py-2.5 text-sm text-text-primary outline-none focus:border-accent"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[10px] text-text-tertiary">Read-only · Up to 24 evidence records · Cached for 24 hours</span>
                <button
                  type="submit"
                  disabled={loading || loadingCatalog || !url.trim()}
                  className="inline-flex items-center gap-2 rounded-sm bg-accent px-4 py-2.5 text-xs font-semibold text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {loading ? 'Measuring…' : 'Run audit'}
                </button>
              </div>
            </form>
          ) : selectedTool ? (
            <div className="rounded-sm border border-border-dim bg-bg-raised p-5">
              <h2 className="text-sm font-semibold text-text-primary">{selectedTool.name}</h2>
              <p className="mt-2 text-xs leading-5 text-text-secondary">{selectedTool.description}</p>
              <p className="mt-3 text-xs text-text-tertiary">This tool is not yet connected to an interactive input form.</p>
            </div>
          ) : (
            <div className="rounded-sm border border-border-dim bg-bg-raised p-5 text-sm text-text-secondary">Select an enabled tool to begin.</div>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-sm border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-300">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result?.status === 'ok' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border-dim bg-bg-raised px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-medium text-text-primary">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Audit completed
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[10px] tabular-nums text-text-tertiary">
                  <span>{result.execution?.elapsedMs ?? 0} ms</span>
                  <span>{result.execution?.costUnits ?? result.costUnits ?? 0} cost units</span>
                  <span>{result.execution?.evidenceCount ?? result.evidence?.length ?? 0} evidence records</span>
                </div>
              </div>

              <section className="rounded-sm border border-border-dim bg-bg-raised p-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary">Measured</h3>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {measured.map(([key, value]) => (
                    <div key={key} className="min-w-0 border-b border-border-dim/70 pb-2">
                      <p className="text-[10px] uppercase tracking-wide text-text-tertiary">{titleCase(key)}</p>
                      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words font-sans text-xs leading-5 text-text-primary">{displayValue(value.value)}</pre>
                      <p className="mt-1 text-[9px] text-text-tertiary">{value.evidenceIds.length} source record(s) · {new Date(value.asOf).toLocaleString()}</p>
                    </div>
                  ))}
                </div>
                <details className="mt-4 border-t border-border-dim pt-3">
                  <summary className="cursor-pointer text-[10px] font-medium uppercase tracking-wider text-text-secondary">Inspect evidence records ({result.evidence?.length ?? 0})</summary>
                  <div className="mt-3 space-y-2">
                    {(result.evidence ?? []).map((item) => (
                      <div key={item.id} className="rounded-sm bg-bg-base p-2">
                        <div className="flex items-center justify-between gap-2 text-[10px] text-text-secondary">
                          <span>{item.source}</span><span>HTTP {item.responseStatus ?? '—'}</span>
                        </div>
                        <p className="mt-1 break-all text-[10px] text-text-tertiary">{item.endpoint}</p>
                        <p className="mt-1 break-all font-mono text-[9px] text-text-tertiary">{item.id} · SHA-256 {item.responseHash.slice(0, 16)}…</p>
                      </div>
                    ))}
                  </div>
                </details>
              </section>

              <section className="rounded-sm border border-border-dim bg-bg-raised p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary">Computed</h3>
                {computedClaims.length ? (
                  <div className="mt-3 space-y-2">
                    {computedClaims.map(([key, value]) => (
                      <div key={key} className="border-b border-border-dim/70 pb-2">
                        <p className="text-[10px] text-text-tertiary">{titleCase(key)}</p>
                        <p className="mt-1 text-xs text-text-primary">{displayValue(value.value)}</p>
                        <p className="mt-1 text-[10px] text-text-secondary">Method: {value.method}</p>
                      </div>
                    ))}
                  </div>
                ) : <p className="mt-2 text-xs text-text-tertiary">No computed claims in this run.</p>}
              </section>

              <section className="rounded-sm border border-border-dim bg-bg-raised p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary">Not measured</h3>
                {notMeasured.length ? (
                  <ul className="mt-3 list-disc space-y-1 pl-4 text-xs leading-5 text-text-secondary">
                    {notMeasured.map((item, index) => <li key={index}>{item}</li>)}
                  </ul>
                ) : <p className="mt-2 text-xs text-text-tertiary">Nothing omitted in this run.</p>}
              </section>
            </div>
          )}

          <section className="rounded-sm border border-border-dim bg-bg-raised p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-text-primary">Recent runs</h2>
              <span className="inline-flex items-center gap-1 text-[10px] text-text-tertiary"><Activity className="h-3 w-3" /> Workspace history</span>
            </div>
            <div className="mt-3 divide-y divide-border-dim">
              {runs.map((run) => (
                <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-text-primary">{titleCase(run.toolId)}</p>
                    <p className="mt-0.5 text-[10px] text-text-tertiary">{new Date(run.startedAt).toLocaleString()} · {run.evidenceIds.length} evidence</p>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] tabular-nums text-text-tertiary">
                    <span>{run.costUnits} units</span>
                    <span className={run.status === 'succeeded' ? 'text-emerald-400' : 'text-text-secondary'}>{run.status}</span>
                    <Clock3 className="h-3 w-3" />
                    <span>{run.durationMs ?? '—'} ms</span>
                  </div>
                </div>
              ))}
              {runs.length === 0 && <p className="py-3 text-xs text-text-tertiary">No runs recorded for this workspace.</p>}
            </div>
          </section>
        </section>
      </div>
    </div>
  );
}
