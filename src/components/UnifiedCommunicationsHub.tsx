import { apiFetch } from '../lib/apiClient';
import React, { useState, useEffect } from 'react';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { 
  MessageSquare, 
  Mail, 
  Phone, 
  Calendar, 
  Send, 
  Sparkles, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Settings2, 
  RefreshCw, 
  Sliders, 
  Search, 
  Filter, 
  ChevronRight, 
  ShieldCheck, 
  ExternalLink,
  Layers,
  ArrowUpRight,
  Copy,
  Zap,
  Check
} from 'lucide-react';
import { Lead } from '../types';
import { useBusinessContext } from '../context/BusinessContext';
import { useToast } from '../context/ToastContext';
import { openHalAssistantWithContext, redactAssistantContactDetails } from '../lib/halAssistantContext';

interface UnifiedCommunicationsHubProps {
  leads: Lead[];
  token: string | null;
  onRefresh?: () => void;
  initialLeadId?: string | null;
}

interface BridgeStatus {
  whatsapp: {
    enabled: boolean;
    displayNumber?: string;
    webhookActive: boolean;
    deliveredCount: number;
    replyRate: number | null;
    status: string;
  };
  email: {
    enabled: boolean;
    provider: string;
    senderEmail: string;
    deliveredCount: number;
    openRate: number | null;
    status: string;
    liveDispatchSupported?: boolean;
  };
  sms: {
    enabled: boolean;
    liveDispatchSupported?: boolean;
    virtualNumber: string;
    deliveredCount: number;
    slaResponseSec: number | null;
    status: string;
  };
  calendar: {
    enabled: boolean;
    bookingUrl: string;
    bookedAppointments: number | null;
    status: string;
  };
}

export const UnifiedCommunicationsHub: React.FC<UnifiedCommunicationsHubProps> = ({ leads, token, onRefresh, initialLeadId }) => {
  const { regionalProfile, activeNiche, workspaceConfig } = useBusinessContext();
  const { showToast } = useToast();

  const [activeChannel, setActiveChannel] = useState<'whatsapp' | 'email' | 'sms' | 'calendar'>('email');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(() => leads.find(lead => lead.id === initialLeadId) || leads[0] || null);
  const [searchQuery, setSearchQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchMode, setDispatchMode] = useState<'simulation' | 'live'>('simulation');
  const [bridges, setBridges] = useState<BridgeStatus | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [dispatchHistory, setDispatchHistory] = useState<any[]>([]);

  const liveDispatchAvailable = activeChannel === 'email'
    ? Boolean(bridges?.email.liveDispatchSupported)
    : activeChannel === 'sms'
      ? Boolean(bridges?.sms.liveDispatchSupported)
      : false;
  const liveDispatchBlockedReason = activeChannel === 'whatsapp'
    ? 'WhatsApp outbound is not implemented. Drafts and simulations only.'
    : activeChannel === 'sms'
      ? 'Live SMS requires a verified Twilio sender, enabled workspace SMS policy and HTTPS callbacks.'
      : activeChannel === 'calendar'
        ? 'Calendar booking is not dispatched from this composer.'
        : 'A verified Resend sender is not configured for this workspace.';

  useEffect(() => {
    if (dispatchMode === 'live' && !liveDispatchAvailable) setDispatchMode('simulation');
  }, [activeChannel, dispatchMode, liveDispatchAvailable]);

  // Fetch Bridge Status
  const fetchBridges = async () => {
    try {
      const res = await apiFetch('/api/outreach/bridges/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        setBridges(data.bridges);
      }
    } catch (_) {}
  };

  // Fetch Dispatch History
  const fetchHistory = async () => {
    try {
      const res = await apiFetch('/api/dispatch/history', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        setDispatchHistory(Array.isArray(data) ? data : []);
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchBridges();
    fetchHistory();
  }, []);

  // A lead selected in Find is carried into Engage, where it remains a draft recipient.
  useEffect(() => {
    if (!initialLeadId) return;
    const handoffLead = leads.find(lead => lead.id === initialLeadId);
    if (handoffLead && handoffLead.id !== selectedLead?.id) setSelectedLead(handoffLead);
  }, [initialLeadId, leads, selectedLead?.id]);

  // Update draft when channel or selected lead changes
  useEffect(() => {
    if (!selectedLead) return;
    const owner = selectedLead.ownerName || 'Business Owner';
    const biz = selectedLead.businessName;
    const city = selectedLead.city;

    if (activeChannel === 'whatsapp') {
      setSubject('');
      setMessage(`Hi ${owner}, I'm reaching out to ask whether ${biz} is open to discussing ways to improve online visibility and lead follow-up in ${city}. If useful, I can share a brief assessment based on publicly available information. Would you be interested?`);
    } else if (activeChannel === 'email') {
      setSubject(`Introductory conversation about online visibility — ${biz}`);
      setMessage(`Hi ${owner},\n\nI'm contacting ${biz} about potential ways to improve online visibility and lead follow-up in ${city}. I have not completed a verified technical audit, so I don't want to assume there is a specific problem.\n\nIf you're interested, I can review publicly available information and share evidence-based findings before recommending any changes.\n\nWould you be open to a brief conversation?\n\nRegards,\n${workspaceConfig.operatorName || 'HAL Team'}`);
    } else if (activeChannel === 'sms') {
      setSubject('');
      setMessage(`Hi ${owner}, I'm reaching out about potential improvements to ${biz}'s online visibility and lead follow-up in ${city}. Would you be open to a short conversation?`);
    } else if (activeChannel === 'calendar') {
      setSubject(`HAL Emergency Dispatch Walkthrough — ${biz}`);
      setMessage(`15-Minute Introductory Review\nAgenda:\n1. Understand your current website and lead follow-up process\n2. Confirm which performance data is available\n3. Agree on next steps based on verified findings in ${city}`);
    }
  }, [activeChannel, selectedLead]);

  // AI Draft with Gemini
  const handleAiDraft = async () => {
    if (!selectedLead) return;
    setIsDrafting(true);
    try {
      const res = await apiFetch('/api/outreach/draft-ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          channel: activeChannel,
          lead: selectedLead,
          niche: activeNiche,
          city: regionalProfile.city,
          customInstructions: customInstructions.trim() || undefined
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Draft request failed (HTTP ${res.status}).`);
      if (!data.draft) throw new Error('The drafting service returned no draft.');
      if (data.draft.subject) setSubject(data.draft.subject);
      if (data.draft.body) setMessage(data.draft.body);
      showToast({
        title: 'AI Copy Generated',
        message: 'Draft generated. Review it before use; it has not been sent.',
        type: 'success'
      });
    } catch (err) {
      showToast({
        title: 'Drafting Error',
        message: 'Could not generate AI draft. Please try again.',
        type: 'error'
      });
    } finally {
      setIsDrafting(false);
    }
  };

  // Dispatch Message
  const handleDispatch = async () => {
    if (!selectedLead || !message.trim()) return;
    const recipient = activeChannel === 'email' ? selectedLead.email : selectedLead.phone;
    if (!recipient) {
      showToast({
        title: 'Contact details missing',
        message: activeChannel === 'email' ? 'This lead has no email address.' : 'This lead has no phone number.',
        type: 'error'
      });
      return;
    }

    setIsDispatching(true);
    const idempotencyKey = crypto.randomUUID();
    try {
      const res = await apiFetch('/api/outreach/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          channel: activeChannel,
          recipient,
          leadId: selectedLead.id,
          leadBusinessName: selectedLead.businessName,
          subject: subject.trim() || undefined,
          message: message.trim(),
          mode: dispatchMode,
          idempotencyKey,
          variables: {
            businessName: selectedLead.businessName,
            ownerName: selectedLead.ownerName || 'Owner',
            city: selectedLead.city,
            serviceType: selectedLead.serviceType || 'Contractor',
            phone: selectedLead.phone || ''
          }
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to dispatch message.');
      }

      showToast({
        title: data.mode === 'live'
          ? (activeChannel === 'sms' ? 'SMS submitted to Twilio' : 'Email submitted to Resend')
          : 'Simulation recorded',
        message: data.mode === 'live'
          ? (activeChannel === 'sms'
            ? `Twilio accepted the SMS request for ${recipient}. Recipient delivery is not yet confirmed.`
            : `Resend accepted the email request for ${recipient}. Recipient delivery is not yet confirmed.`)
          : `Prepared a ${activeChannel.toUpperCase()} message for ${recipient}. No external message was sent.`,
        type: 'success'
      });

      fetchHistory();
      fetchBridges();
      if (onRefresh) onRefresh();
    } catch (err: any) {
      showToast({
        title: 'Dispatch Failed',
        message: err.message || 'Error transmitting message through bridge.',
        type: 'error'
      });
    } finally {
      setIsDispatching(false);
    }
  };

  const filteredLeads = leads.filter(l => 
    l.businessName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    l.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (l.ownerName && l.ownerName.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* ─── TOP BRIDGE CONNECTION TELEMETRY STRIP ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3 border-y border-border-dim/70">
        {/* WhatsApp Bridge Card */}
        <div className="py-3 border-b border-border-dim/60 flex flex-col justify-between space-y-3 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-emerald-600 dark:text-emerald-400">
                <WhatsAppIcon className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-text-primary">WhatsApp</span>
            </div>
            <span className="inline-flex max-w-full flex-wrap items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-mono">
              <span className={bridges?.whatsapp.enabled ? "w-2 h-2 rounded-full bg-amber-500" : "w-2 h-2 rounded-full bg-slate-500"}></span>
              <span>Outbound unavailable</span>
            </span>
          </div>
          <div>
            <div className="text-lg font-mono font-black text-text-primary tabular-nums">
              {bridges?.whatsapp.replyRate == null ? '—' : `${bridges.whatsapp.replyRate}%`}
            </div>
            <div className="text-[11px] text-text-secondary mt-0.5">
              Outbound unavailable · drafts and simulations only
            </div>
          </div>
        </div>

        {/* Email Sequence Bridge Card */}
        <div className="py-3 border-b border-border-dim/60 flex flex-col justify-between space-y-3 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sky-600 dark:text-sky-400">
                <Mail className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-text-primary">Email</span>
            </div>
            <span className="inline-flex max-w-full flex-wrap items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 font-mono">
              <span className={bridges?.email.enabled ? "w-2 h-2 rounded-full bg-amber-500" : "w-2 h-2 rounded-full bg-slate-500"}></span>
              <span>{bridges?.email.status === 'configured_unverified' ? 'Configured · unverified' : 'Not configured'}</span>
            </span>
          </div>
          <div>
            <div className="text-lg font-mono font-black text-text-primary tabular-nums">
              {bridges?.email.openRate == null ? '—' : `${bridges.email.openRate}%`}
            </div>
            <div className="text-[11px] text-text-secondary mt-0.5">
              Open rate unavailable · {bridges?.email.deliveredCount ?? 0} delivered
            </div>
          </div>
        </div>

        {/* Twilio SMS Bridge Card */}
        <div className="py-3 border-b border-border-dim/60 flex flex-col justify-between space-y-3 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-amber-600 dark:text-amber-400">
                <Phone className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-text-primary">SMS</span>
            </div>
            <span className="inline-flex max-w-full flex-wrap items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-mono">
              <span className={bridges?.sms.enabled ? "w-2 h-2 rounded-full bg-amber-500" : "w-2 h-2 rounded-full bg-slate-500"}></span>
              <span>{bridges?.sms.status === 'configured_verified' ? 'Live ready' :
                bridges?.sms.status === 'sender_verification_required' ? 'Verify sender' :
                bridges?.sms.status === 'disabled_by_workspace' ? 'Disabled in settings' :
                bridges?.sms.status === 'callback_configuration_required' ? 'Callbacks required' :
                'Not configured'}</span>
            </span>
          </div>
          <div>
            <div className="text-lg font-mono font-black text-text-primary tabular-nums">
              {bridges?.sms.slaResponseSec == null ? '—' : `${bridges.sms.slaResponseSec}s`}
            </div>
            <div className="text-[11px] text-text-secondary mt-0.5">
              Response SLA unavailable · {bridges?.sms.deliveredCount ?? 0} delivered
            </div>
          </div>
        </div>

        {/* Calendar Sync Card */}
        <div className="py-3 border-b border-border-dim/60 flex flex-col justify-between space-y-3 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-purple-600 dark:text-purple-400">
                <Calendar className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-text-primary">Calendar Booking</span>
            </div>
            <span className="inline-flex max-w-full flex-wrap items-center gap-1 text-[11px] text-purple-600 dark:text-purple-400 font-mono">
              <span className={bridges?.calendar.enabled ? "w-2 h-2 rounded-full bg-amber-500" : "w-2 h-2 rounded-full bg-slate-500"}></span>
              <span>{bridges?.calendar.status === 'configured_unverified' ? 'Configured · unverified' : 'Not configured'}</span>
            </span>
          </div>
          <div>
            <div className="text-lg font-mono font-black text-text-primary tabular-nums">
              {bridges?.calendar.bookedAppointments == null ? '—' : bridges.calendar.bookedAppointments}
            </div>
            <div className="text-[11px] text-text-secondary mt-0.5">
              Appointments booked · reporting not connected
            </div>
          </div>
        </div>
      </div>

      {/* ─── MAIN WORKSPACE: PROSPECT QUEUE + INTERACTIVE COMPOSER ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Targeted Prospect Directory (5 cols) */}
        <div className="lg:col-span-5 min-w-0 space-y-4 py-3">
          <div className="flex items-center justify-between pb-2 border-b border-border-dim">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Harvested Prospect Directory</h3>
              <p className="text-[11px] text-text-secondary">Select prospect for individualized outreach</p>
            </div>
            <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {filteredLeads.length} leads
            </span>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter by business or city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-bg-base border border-border-default text-text-primary placeholder-text-tertiary text-xs focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Lead List */}
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {filteredLeads.length === 0 ? (
              <div className="p-6 text-center text-text-tertiary text-xs">
                No leads match your search query.
              </div>
            ) : (
              filteredLeads.map((ld) => {
                const isSelected = selectedLead?.id === ld.id;
                return (
                  <div
                    key={ld.id}
                    onClick={() => setSelectedLead(ld)}
                    className={`px-2 py-3 border-b border-border-dim/60 border-l-2 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-amber-500/5 border-l-amber-500'
                        : 'bg-transparent border-l-transparent hover:bg-bg-subtle/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-text-primary truncate">{ld.businessName}</h4>
                        {ld.status === 'contacted' && (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">✓ Contacted</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-text-secondary mt-0.5">
                        <span>{ld.city}</span>
                        <span>·</span>
                        <span>{ld.ownerName || 'Owner'}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        {ld.urgencyScore ? `${ld.urgencyScore}/10` : 'Urgent'}
                      </div>
                      <span className="text-[10px] text-text-tertiary block">Territory Score</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Multi-Channel Composer & Dispatch Studio (7 cols) */}
        <div className="lg:col-span-7 min-w-0 space-y-4 py-3 lg:border-l lg:border-border-dim lg:pl-6">
          {/* Channel Selector Tab Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-border-dim">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" role="group" aria-label="Draft channel">
              <button
                type="button"
                onClick={() => setActiveChannel('whatsapp')}
                aria-pressed={activeChannel === 'whatsapp'}
                className={`inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1.5 px-0 py-2 border-b-2 font-medium transition-colors cursor-pointer ${
                  activeChannel === 'whatsapp' ? 'border-accent text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'
                }`}
              >
                <WhatsAppIcon className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveChannel('email')}
                aria-pressed={activeChannel === 'email'}
                className={`inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1.5 px-0 py-2 border-b-2 font-medium transition-colors cursor-pointer ${
                  activeChannel === 'email' ? 'border-accent text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveChannel('sms')}
                aria-pressed={activeChannel === 'sms'}
                className={`inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1.5 px-0 py-2 border-b-2 font-medium transition-colors cursor-pointer ${
                  activeChannel === 'sms' ? 'border-accent text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'
                }`}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>SMS</span>
              </button>
              <button
                type="button"
                disabled
                title="Calendar booking is handled separately and is not available in this dispatch composer."
                aria-label="Calendar"
                className="inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1.5 px-0 py-2 border-b-2 border-transparent font-medium text-text-tertiary opacity-60 cursor-not-allowed"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Calendar</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isDrafting}
              onClick={handleAiDraft}
              className="inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1.5 text-xs font-semibold text-accent hover:text-text-primary transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isDrafting ? 'Drafting...' : 'AI Polish with Gemini'}</span>
            </button>
          </div>

          {activeChannel === 'whatsapp' && (
            <div role="status" className="rounded-lg border border-border-dim bg-bg-base px-3 py-2 text-xs text-text-secondary">
              WhatsApp outbound is not implemented. You can prepare a draft or record a simulation; no WhatsApp message will be sent.
            </div>
          )}
          {activeChannel === 'sms' && !liveDispatchAvailable && (
            <div role="status" className="rounded-lg border border-border-dim bg-bg-base px-3 py-2 text-xs text-text-secondary">
              Live SMS is unavailable until this workspace has an enabled SMS policy, verified Twilio sender and HTTPS status/inbound callbacks. Simulation remains available.
            </div>
          )}
          {/* Active Target Banner */}
          {selectedLead && (
            <div className="py-3 border-y border-border-dim/60 flex items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-[10px] text-text-tertiary uppercase tracking-wider block font-semibold">Recipient</span>
                <span className="font-bold text-text-primary">{selectedLead.businessName}</span>
                <span className="text-text-secondary ml-1">({selectedLead.city} · {selectedLead.ownerName || 'Owner'})</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-text-tertiary uppercase tracking-wider block font-semibold">Destination</span>
                <span className="font-mono text-amber-400 font-bold">
                  {activeChannel === 'email' ? (selectedLead.email || 'Not provided') : (selectedLead.phone || 'Not provided')}
                </span>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => openHalAssistantWithContext({
                title: 'Outreach draft review',
                source: 'outreach',
                prompt: [
                  'Review the current outreach draft for clarity, relevance, accuracy and tone. Suggest improvements and return a revised draft if useful.',
                  'Draft-only request: do not send, schedule, simulate or dispatch anything. Do not create a contact record or change CRM status.',
                  'Do not infer private recipient data. The recipient address and phone number are intentionally excluded.',
                  `Channel: ${activeChannel}`,
                  `Business: ${selectedLead?.businessName || 'not selected'}`,
                  `City: ${selectedLead?.city || 'not recorded'}`,
                  `Trade: ${selectedLead?.serviceType || 'not recorded'}`,
                  `CRM status: ${selectedLead?.status || 'not recorded'}`,
                  `Subject: ${redactAssistantContactDetails(subject).slice(0, 240) || 'not set'}`,
                  `Draft body: ${redactAssistantContactDetails(message).slice(0, 4200) || 'empty'}`,
                  `Operator guidance: ${redactAssistantContactDetails(customInstructions).slice(0, 800) || 'none'}`,
                ].join('\n'),
              })}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-accent hover:text-text-primary transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" /> Ask HAL to review draft
            </button>
          </div>

          {/* Subject Line (For Email / Calendar) */}
          {(activeChannel === 'email' || activeChannel === 'calendar') && (
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">Subject Line</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Enter compelling, personalized subject line..."
                className="w-full px-3 py-2 rounded-xl bg-bg-base border border-border-default text-text-primary text-xs focus:outline-none focus:border-amber-400"
              />
            </div>
          )}

          {/* Message Body */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="engage-message-content" className="text-[11px] font-semibold text-text-secondary">Message Content</label>
              <span className="text-[10px] font-mono text-text-tertiary">
                Variables: {'{{businessName}} · {{city}} · {{ownerName}}'}
              </span>
            </div>
            <textarea
              id="engage-message-content"
              rows={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 rounded-xl bg-bg-base border border-border-default text-text-primary text-xs font-mono leading-relaxed focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Custom Instruction Bar for Gemini */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Custom AI guidance (e.g., 'Emphasize frozen pipe weekend emergencies')..."
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-bg-base border border-border-dim text-text-primary placeholder-text-tertiary focus:outline-none focus:border-amber-400"
            />
            <div className="flex items-center gap-4 border-b border-border-dim/70">
            <button type="button" onClick={() => setDispatchMode('simulation')} className={`px-0 py-2 border-b-2 text-xs font-semibold ${dispatchMode === 'simulation' ? 'border-accent text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'}`}>Simulation</button>
            <button
              type="button"
              onClick={() => setDispatchMode('live')}
              disabled={!liveDispatchAvailable}
              title={liveDispatchAvailable ? (activeChannel === 'sms' ? 'Submit a consented SMS through the verified Twilio sender' : 'Submit an email through the configured Resend sender') : liveDispatchBlockedReason}
              className={`px-0 py-2 border-b-2 text-xs font-semibold ${dispatchMode === 'live' ? 'border-accent text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              Live {activeChannel === 'sms' ? 'SMS' : activeChannel === 'email' ? 'email' : 'unavailable'}
            </button>
          </div>
          <button
            type="button"
            disabled={isDispatching || (dispatchMode === 'live' && !liveDispatchAvailable)}
            onClick={handleDispatch}
            className="px-4 py-2 rounded-sm bg-accent hover:bg-accent/90 text-accent-contrast font-semibold text-xs transition-colors flex items-center gap-2 shadow-none cursor-pointer disabled:opacity-50"
          >
            {isDispatching ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{dispatchMode === 'live' ? (activeChannel === 'sms' ? 'Submitting SMS...' : 'Submitting email...') : 'Recording simulation...'}</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>{dispatchMode === 'live' ? (activeChannel === 'sms' ? 'Send real SMS' : 'Send real email') : 'Record simulated dispatch'}</span>
              </>
            )}
          </button>
          </div>
        </div>
      </div>

      {/* ─── LIVE DISPATCH & CONVERSION AUDIT LEDGER ─── */}
      <div className="border-t border-border-dim/70 pt-4 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-border-dim">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Dispatch History
            </h4>
          </div>
          <span className="text-[10px] font-mono text-text-secondary">Encryption status not verified</span>
        </div>

        {dispatchHistory.length === 0 ? (
          <div className="p-8 text-center text-text-tertiary text-xs">
            No simulations recorded yet. Use the button above to record a simulation; no external message will be sent.
          </div>
        ) : (
          <div className="divide-y divide-border-dim/60 max-h-72 overflow-y-auto">
            {dispatchHistory.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                    item.channel === 'whatsapp' ? 'bg-emerald-500/20 text-emerald-400' :
                    item.channel === 'email' ? 'bg-sky-500/20 text-sky-400' : 'bg-amber-500/20 text-amber-400'
                  }`}>
                    {item.channel}
                  </span>
                  <div>
                    <span className="font-bold text-text-primary">{item.leadBusinessName}</span>
                    <span className="text-text-secondary text-[11px] ml-2 font-mono">{item.recipient}</span>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-[11px]">
                  <span className="text-text-secondary font-mono hidden sm:inline">{item.providerId || 'Simulation only'}</span>
                  <span className="text-text-secondary font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {item.status === 'delivered' ? 'Delivered' :
                      item.status === 'submitted' ? 'Submitted to provider' :
                      item.status === 'processing' ? 'Sending' :
                      item.status === 'queued' ? 'Scheduled' :
                      item.status === 'retrying' ? 'Retry scheduled' :
                      item.status === 'suppressed' ? 'Not sent: consent/policy' :
                      item.status === 'failed' ? 'Failed' :
                      item.status === 'dead_letter' ? 'Needs support review' :
                      item.status === 'requires_manual_reconciliation' || item.status === 'unknown' ? 'Delivery status needs review' :
                      'Simulation recorded'}
                  </span>
                  <span className="text-text-tertiary font-mono text-[10px]">
                    {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
