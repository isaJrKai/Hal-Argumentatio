import { apiFetch } from '../lib/apiClient';
import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Clock, 
  ShieldCheck, 
  ExternalLink, 
  Sparkles, 
  Layers, 
  Check, 
  FileText,
  Activity,
  ArrowRight,
  TrendingUp,
  FolderCheck
} from 'lucide-react';
import { ClientProject } from '../types';

interface PublicPortalPageProps {
  token: string;
  onNavigateToLogin: () => void;
}

export default function PublicPortalPage({ token, onNavigateToLogin }: PublicPortalPageProps) {
  const [project, setProject] = useState<Partial<ClientProject> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const fetchPortalData = async () => {
      setLoading(true);
      setError(null);
      setProject(null);
      try {
        const res = await apiFetch(`/api/portal/project/${encodeURIComponent(token)}`, { signal: controller.signal });
        if (res.status === 404) {
          setError('This client portal link is invalid or the project is unavailable.');
          return;
        }
        if (!res.ok) throw new Error(`Client portal request failed (HTTP ${res.status}).`);
        const data = await res.json();
        if (!data || typeof data !== 'object' || typeof data.businessName !== 'string') {
          throw new Error('Client portal returned an invalid project record.');
        }
        setProject(data);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Failed to connect to the client portal service.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void fetchPortalData();
    return () => controller.abort();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-base text-text-primary flex items-center justify-center font-mono text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400 animate-spin" />
          <span>Loading client project...</span>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-screen bg-bg-base text-text-primary flex flex-col items-center justify-center p-6 text-center font-mono">
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded text-rose-400 max-w-md space-y-2">
          <h3 className="font-bold text-sm">PORTAL ACCESS ERROR</h3>
          <p className="text-xs">{error || 'Unable to load project.'}</p>
          <button 
            onClick={onNavigateToLogin}
            className="mt-3 px-3 py-1.5 bg-bg-raised text-text-primary border border-border-dim hover:bg-bg-subtle font-bold rounded text-xs uppercase"
          >
            Operator Sign In
          </button>
        </div>
      </div>
    );
  }

  const milestones = Array.isArray(project.milestones) ? project.milestones : [];
  const completedMilestones = milestones.filter(m => m.status === 'completed').length;
  const totalMilestones = milestones.length;
  const progressPct = totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : null;

  return (
    <div className="min-h-screen bg-bg-base text-text-primary font-sans selection:bg-emerald-500/30 selection:text-white pb-16">
      
      {/* BRANDING HEADER */}
      <header className="border-b border-border-dim bg-bg-raised/90 sticky top-0 z-30 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-mono font-black text-sm">
            H
          </div>
          <div>
            <h1 className="text-sm font-bold text-text-primary tracking-wide">{project.businessName}</h1>
            <span className="text-[10px] font-mono text-text-secondary uppercase">Client Project Portal • Tier: {project.packageTier}</span>
          </div>
        </div>

        <button
          onClick={onNavigateToLogin}
          className="text-xs font-mono text-text-secondary hover:text-text-primary uppercase transition-colors"
        >
          Agency Login
        </button>
      </header>

      {/* MAIN CONTAINER */}
      <main className="max-w-4xl mx-auto px-6 pt-8 space-y-8">
        
        {/* EXECUTIVE PROGRESS HERO */}
        <div className="bg-bg-raised border border-border-dim rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold block">
                Project Status • {(project.status ? project.status.replace('_', ' ') : 'NOT PROVIDED').toUpperCase()}
              </span>
              <h2 className="text-2xl font-bold text-text-primary mt-1">Infrastructure & Growth Roadmap</h2>
              <p className="text-xs text-text-secondary mt-1 max-w-xl leading-relaxed">
                Track the project milestones and asset-intake statuses recorded by your service provider.
              </p>
            </div>

            <div className="text-right font-mono">
              <span className="text-[10px] text-text-secondary block uppercase">Milestone Completion</span>
              <span className="text-3xl font-extrabold text-emerald-400">{progressPct !== null ? `${progressPct}%` : 'Not available'}</span>
            </div>
          </div>

          {/* PROGRESS BAR */}
          <div className="w-full h-2 bg-bg-subtle rounded-full overflow-hidden border border-border-dim">
            <div 
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
              style={{ width: `${progressPct ?? 0}%` }}
            />
          </div>

          {/* PROJECT STATUS — no synthetic audit scores */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 bg-bg-base border border-border-dim rounded">
              <span className="text-[10px] font-mono text-text-secondary uppercase font-bold block">Milestones Complete</span>
              <div className="text-xl font-bold text-text-primary mt-1">{completedMilestones} / {totalMilestones || '—'}</div>
              <span className="text-[10px] text-text-tertiary font-mono">Provider-recorded statuses</span>
            </div>

            <div className="p-4 bg-bg-base border border-emerald-500/30 rounded">
              <span className="text-[10px] font-mono text-emerald-400 uppercase font-bold block">Completion</span>
              <div className="text-xl font-bold text-emerald-400 mt-1">{progressPct !== null ? `${progressPct}%` : 'Not available'}</div>
              <span className="text-[10px] text-text-tertiary font-mono">Calculated from completed milestones</span>
            </div>

            <div className="p-4 bg-bg-base border border-border-dim rounded">
              <span className="text-[10px] font-mono text-text-secondary uppercase font-bold block">Service</span>
              <div className="text-xl font-bold text-text-primary mt-1">{project.serviceType || 'Not provided'}</div>
              <span className="text-[10px] text-text-tertiary font-mono">{project.city || 'Location not provided'}</span>
            </div>
          </div>
        </div>

        {/* MILESTONE DELIVERY STAGES */}
        <div className="bg-bg-raised border border-border-dim rounded-lg p-6 space-y-4">
          <h3 className="text-sm font-mono font-bold text-text-primary uppercase tracking-wider flex items-center gap-2 border-b border-border-dim pb-3">
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>Project Milestones & Notes</span>
          </h3>

          <div className="space-y-3">
            {project.milestones?.map((ms, idx) => (
              <div 
                key={ms.id}
                className={`p-4 rounded border transition-all ${
                  ms.status === 'completed' 
                    ? 'bg-emerald-500/5 border-emerald-500/30' 
                    : ms.status === 'in_progress'
                    ? 'bg-blue-500/5 border-blue-500/30'
                    : 'bg-bg-base border-border-dim'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 ${
                      ms.status === 'completed' 
                        ? 'bg-emerald-500 text-black' 
                        : ms.status === 'in_progress'
                        ? 'bg-blue-500 text-white animate-pulse'
                        : 'bg-bg-subtle text-text-secondary border border-border-dim'
                    }`}>
                      {ms.status === 'completed' ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : idx + 1}
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-text-primary">{ms.title}</h4>
                      <p className="text-xs text-text-secondary mt-1 leading-relaxed">{ms.description}</p>
                      
                      {ms.deliverablesProof && (
                        <div className="mt-2 text-[11px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Reference: {ms.deliverablesProof}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <span className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded shrink-0 ${
                    ms.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                    ms.status === 'in_progress' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                    'bg-bg-subtle text-text-secondary border border-border-dim'
                  }`}>
                    {ms.status === 'completed' ? 'Marked complete' : ms.status.replace('_', ' ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ASSET INTAKE & SECURITY */}
        <div className="bg-bg-raised border border-border-dim rounded-lg p-6 space-y-4">
          <h3 className="text-sm font-mono font-bold text-text-primary uppercase tracking-wider flex items-center gap-2 border-b border-border-dim pb-3">
            <FolderCheck className="w-4 h-4 text-emerald-400" />
            <span>Asset Intake Status</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
            {project.assets?.map(asset => (
              <div key={asset.id} className="p-3 bg-bg-base border border-border-dim rounded flex items-center justify-between">
                <div>
                  <span className="font-bold text-text-primary block">{asset.name}</span>
                  <span className="text-[10px] text-text-secondary uppercase">{asset.category.replace('_', ' ')}</span>
                </div>
                <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                  asset.status === 'verified' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                  asset.status === 'received' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                  'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                }`}>
                  {asset.status === 'verified' ? 'Marked verified' : asset.status}
                </span>
              </div>
            ))}
          </div>
        </div>

      </main>

      <footer className="max-w-4xl mx-auto px-6 mt-12 text-center text-text-tertiary text-xs font-mono">
        This portal displays project details and status updates shared by your service provider.
      </footer>

    </div>
  );
}
