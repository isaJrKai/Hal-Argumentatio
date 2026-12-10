import { apiFetch } from '../lib/apiClient';
import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  RefreshCw, 
  Database, 
  Mail, 
  Calendar, 
  Share2, 
  FileText, 
  Sparkles, 
  Key, 
  Send, 
  Trash2, 
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  Radio,
  MessageSquare
} from 'lucide-react';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Card, CardContent } from './ui/Card';
import { useToast } from '../context/ToastContext';
import { 
  initGoogleWorkspaceAuth, 
  googleWorkspaceSignIn, 
  googleWorkspaceLogout, 
  listCalendarEvents,
  sendGmailMessage,
  isGoogleWorkspaceConfigured,
  CalendarEvent
} from '../lib/googleWorkspace';
import { User } from '@firebase/auth';
import { ProviderBrandIcon } from './ProviderBrandIcon';
import { CommunicationsSetupPanel } from './CommunicationsSetupPanel';

export default function ConnectorsPanel() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'workspace' | 'communications' | 'meta' | 'infrastructure'>('workspace');

  // ─── GOOGLE WORKSPACE STATE ────────────────────────────────────────────────
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(true);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [gmailTestRecipient, setGmailTestRecipient] = useState('');
  const [isSendingGmailTest, setIsSendingGmailTest] = useState(false);
  const [gmailTestResult, setGmailTestResult] = useState<string | null>(null);

  // ─── EMAIL DISPATCH & PASSWORD RESET DELIVERY STATE ───────────────────────
  const [resendApiKey, setResendApiKey] = useState('');
  const [isSavingEmailKey, setIsSavingEmailKey] = useState(false);
  const [testEmailAddress, setTestEmailAddress] = useState('admin@company.com');
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{
    success: boolean;
    message: string;
    resetUrl?: string;
    emailDispatched?: boolean;
  } | null>(null);

  useEffect(() => {
    // Remove legacy browser-stored provider secret; credentials now live encrypted server-side.
    localStorage.removeItem('hal_resend_api_key');
  }, []);

  const handleSaveResendKey = async () => {
    if (!resendApiKey.trim()) return;
    setIsSavingEmailKey(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('halbiz_auth_token') || '';
      const res = await apiFetch('/api/connectors/credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ service: 'resend', keyVal: resendApiKey.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Resend credential was not saved.');
      setResendApiKey('');
      toast({
        variant: 'success',
        title: 'Email Dispatch API Key Saved',
        description: 'Resend API key stored securely in backend credentials.',
        whatNext: 'You can now dispatch a test password reset email below.'
      });
    } catch (err: any) {
      toast({
        variant: 'danger',
        title: 'Failed to Save Key',
        description: err.message
      });
    } finally {
      setIsSavingEmailKey(false);
    }
  };

  const handleSendTestResetEmail = async () => {
    if (!testEmailAddress.trim()) {
      toast({ variant: 'warning', title: 'Email Required', description: 'Enter an email address to send the test password reset link.' });
      return;
    }
    setIsSendingTestEmail(true);
    setTestEmailResult(null);
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmailAddress.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch test reset link');
      setTestEmailResult({
        success: true,
        message: data.message,
        resetUrl: data.resetUrl,
        emailDispatched: data.emailDispatched
      });
      toast({
        variant: data.emailDispatched ? 'success' : 'info',
        title: data.emailDispatched ? 'Reset Email Dispatched to Inbox!' : 'Reset Link Generated',
        description: data.emailDispatched ? `Sent to ${testEmailAddress}. Check inbox.` : 'Link created. Connect Resend or Gmail to deliver directly.'
      });
    } catch (err: any) {
      setTestEmailResult({
        success: false,
        message: err.message
      });
      toast({ variant: 'danger', title: 'Test Dispatch Failed', description: err.message });
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  useEffect(() => {
    const unsubscribe = initGoogleWorkspaceAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleToken(token);
        setIsGoogleLoading(false);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
        setIsGoogleLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleConnect = async () => {
    setIsGoogleLoading(true);
    try {
      const res = await googleWorkspaceSignIn();
      if (res) {
        setGoogleUser(res.user);
        setGoogleToken(res.accessToken);
        toast({
          variant: 'success',
          title: 'Google Workspace Connected',
          description: `Authenticated as ${res.user.email} with Drive, Calendar, and Gmail scopes.`,
          whatNext: 'HAL can now schedule appointments and access shared drive documents.'
        });
      }
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-closed-by-user' ||
        err?.message?.includes('popup-closed-by-user') ||
        err?.code === 'auth/cancelled-popup-request'
      ) {
        return;
      }
      toast({
        variant: 'danger',
        title: 'Authentication Aborted',
        description: err.message || 'Google Workspace sign-in could not be completed.'
      });
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleGoogleDisconnect = async () => {
    try {
      await googleWorkspaceLogout();
      setGoogleUser(null);
      setGoogleToken(null);
      setCalendarEvents([]);
      toast({
        variant: 'info',
        title: 'Google Workspace Disconnected',
        description: 'Access tokens cleared from local session.'
      });
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleCheckCalendar = async () => {
    if (!googleToken) return;
    setIsLoadingEvents(true);
    try {
      const events = await listCalendarEvents(googleToken);
      setCalendarEvents(events);
      toast({
        variant: 'success',
        title: 'Calendar Synchronized',
        description: `Retrieved ${events.length} upcoming schedule slots from Google Calendar.`
      });
    } catch (err: any) {
      toast({
        variant: 'danger',
        title: 'Calendar Sync Failed',
        description: err.message || 'Ensure your Google account has Calendar permissions enabled.'
      });
    } finally {
      setIsLoadingEvents(false);
    }
  };

  const handleSendGmailTest = async () => {
    const recipient = gmailTestRecipient.trim().toLowerCase();
    if (!googleToken) {
      toast({ variant: 'warning', title: 'Gmail Not Connected', description: 'Connect Google Workspace before sending a Gmail test.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      toast({ variant: 'warning', title: 'Valid Recipient Required', description: 'Enter the email address that should receive the test message.' });
      return;
    }

    setIsSendingGmailTest(true);
    setGmailTestResult(null);
    try {
      const sent = await sendGmailMessage(googleToken, {
        to: recipient,
        subject: 'HAL Gmail connection test',
        bodyHtml: '<p>This is a test message sent from HAL using the Gmail API.</p><p>No prospect outreach or password-reset message was sent.</p>'
      });
      setGmailTestResult(`Gmail accepted the test message. Message ID: ${sent.id}`);
      toast({ variant: 'success', title: 'Gmail Test Sent', description: `Google accepted the message for ${recipient}.` });
    } catch (error: any) {
      const message = error?.message || 'Gmail could not send the test message.';
      setGmailTestResult(message);
      toast({ variant: 'danger', title: 'Gmail Test Failed', description: message });
    } finally {
      setIsSendingGmailTest(false);
    }
  };

  // ─── COMMUNICATIONS & WEBHOOK STATE ────────────────────────────────────────
  const [leadsList, setLeadsList] = useState<any[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [simulatedChannel, setSimulatedChannel] = useState<'whatsapp' | 'sms'>('whatsapp');
  const [simulatedFromPhone, setSimulatedFromPhone] = useState('+14035550192');
  const [simulatedMessage, setSimulatedMessage] = useState('Yes, we received your website audit and want to schedule a review for Tuesday.');
  const [isSimulating, setIsSimulating] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  useEffect(() => {
    const fetchLeads = async () => {
      try {
        const token = localStorage.getItem('token') || localStorage.getItem('halbiz_auth_token') || '';
        const res = await apiFetch('/api/leads', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setLeadsList(data);
          if (data.length > 0) {
            setSelectedLeadId(data[0].id);
          }
        }
      } catch (e) {
        console.error('Failed to load leads for simulator', e);
      }
    };
    fetchLeads();
  }, []);

  const handleCopyUrl = (path: string) => {
    const fullUrl = `${window.location.origin}${path}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedUrl(path);
    setTimeout(() => setCopiedUrl(null), 2500);
    toast({
      variant: 'info',
      title: 'Webhook URL Copied',
      description: fullUrl,
      whatNext: 'Paste this into your Twilio Console under Phone Numbers > Messaging Webhook.'
    });
  };

  const handleSimulateInboundWebhook = async () => {
    setIsSimulating(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('halbiz_auth_token') || '';
      const res = await apiFetch('/api/webhooks/test-inbound', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          channel: simulatedChannel,
          from: simulatedFromPhone,
          body: simulatedMessage,
          leadId: selectedLeadId || undefined
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to simulate inbound webhook');

      toast({
        variant: 'success',
        title: `Inbound ${simulatedChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'} Received!`,
        description: `Lead updated. Real-time alert dispatched to system header.`,
        whatNext: 'Check the top telemetry bell icon and the Leads CRM board.'
      });
    } catch (err: any) {
      toast({
        variant: 'danger',
        title: 'Simulation Failed',
        description: err.message
      });
    } finally {
      setIsSimulating(false);
    }
  };

  // ─── META ADS STATE ────────────────────────────────────────────────────────
  const [metaToken, setMetaToken] = useState('');
  const [metaAdAccountId, setMetaAdAccountId] = useState('');
  const [isTestingMeta, setIsTestingMeta] = useState(false);
  const [metaStatus, setMetaStatus] = useState<'idle' | 'configured' | 'error'>('idle');

  useEffect(() => {
    // Remove legacy browser-stored Meta secrets; use the encrypted server-side vault.
    localStorage.removeItem('hal_meta_token');
    localStorage.removeItem('hal_meta_ad_account_id');
    const authToken = localStorage.getItem('halbiz_auth_token') || localStorage.getItem('token') || '';
    apiFetch('/api/connectors/credentials', { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} })
      .then(response => response.ok ? response.json() : null)
      .then(data => setMetaStatus(data?.configured?.metaAds ? 'configured' : 'idle'))
      .catch(() => setMetaStatus('idle'));
  }, []);

  const handleSaveMetaCredentials = async () => {
    if (!metaToken.trim() || !metaAdAccountId.trim()) {
      toast({
        variant: 'warning',
        title: 'Missing Required Fields',
        description: 'Provide both the Meta System User Access Token and Ad Account ID.'
      });
      return;
    }

    setIsTestingMeta(true);
    try {
      const authToken = localStorage.getItem('halbiz_auth_token') || localStorage.getItem('token') || '';
      const saveCredential = async (service: string, keyVal: string) => {
        const response = await apiFetch('/api/connectors/credentials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ service, keyVal })
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || `Could not save ${service}.`);
      };

      await saveCredential('metaAds', metaToken.trim());
      await saveCredential('metaAdsAccountId', metaAdAccountId.trim());
      setMetaToken('');
      setMetaAdAccountId('');
      setMetaStatus('configured');
      toast({
        variant: 'info',
        title: 'Meta credentials saved',
        description: 'Credentials were saved to HAL’s encrypted server-side vault. Provider connectivity has not been tested, so the integration remains unverified.'
      });
    } catch (err: any) {
      setMetaStatus('error');
      toast({
        variant: 'danger',
        title: 'Could not save Meta credentials',
        description: err.message || 'The encrypted credential save failed.'
      });
    } finally {
      setIsTestingMeta(false);
    }
  };

  // ─── SYSTEM PURGE MOCK DATA ────────────────────────────────────────────────
  const [isPurging, setIsPurging] = useState(false);

  const handlePurgeMockData = async () => {
    setIsPurging(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('halbiz_auth_token') || '';
      const res = await apiFetch('/api/system/purge-fake-data', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to purge mock data');

      toast({
        variant: 'success',
        title: 'Mock Seed Residue Purged',
        description: `Purge completed. ${typeof data.remainingRealLeads === 'number' ? data.remainingRealLeads : 'Unknown number of'} records remain; their authenticity has not been independently verified.`,
        whatNext: 'Review remaining records and source evidence before live outreach.'
      });
    } catch (err: any) {
      toast({
        variant: 'danger',
        title: 'Purge Failed',
        description: err.message
      });
    } finally {
      setIsPurging(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Integrations
            </h1>
            <Badge variant="neutral">
              Verification required
            </Badge>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 max-w-2xl">
            A saved credential does not confirm a live connection. Run a test to verify each integration.
          </p>
        </div>

        <details className="relative">
          <summary className="cursor-pointer text-xs text-text-secondary hover:text-text-primary">Advanced</summary>
          <div className="absolute right-0 z-10 mt-2 rounded-lg border border-border-default bg-bg-raised p-3 shadow-lg">
            <Button variant="outline" size="sm" onClick={handlePurgeMockData} disabled={isPurging} className="text-xs border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10">
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              {isPurging ? 'Removing demo data...' : 'Remove demo data'}
            </Button>
          </div>
        </details>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        <button
          onClick={() => setActiveTab('workspace')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
            activeTab === 'workspace' 
              ? 'bg-accent text-black shadow-sm' 
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <ProviderBrandIcon brand="google" label="Google" className="h-5 w-5" />
          <span>Google Workspace</span>
          {googleUser && (
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('communications')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
            activeTab === 'communications' 
              ? 'bg-accent text-black shadow-sm' 
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Messaging</span>
        </button>

        <button
          onClick={() => setActiveTab('meta')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
            activeTab === 'meta' 
              ? 'bg-accent text-black shadow-sm' 
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <ProviderBrandIcon brand="meta" label="Meta" className="h-5 w-5" />
          <span>Meta Ads</span>
          {metaStatus === 'configured' && (
            <span className="w-2 h-2 rounded-full bg-sky-400" title="Credentials saved; live connection not verified." />
          )}
        </button>

        <button
          onClick={() => setActiveTab('infrastructure')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
            activeTab === 'infrastructure' 
              ? 'bg-accent text-black shadow-sm' 
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Infrastructure</span>
        </button>
      </div>

      {/* ─── TAB 1: UNIFIED GOOGLE WORKSPACE ───────────────────────────────── */}
      {activeTab === 'workspace' && (
        <div className="space-y-6">
          <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <ProviderBrandIcon brand="googlegemini" label="Google" className="h-10 w-10" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Google Workspace
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Connect Google Drive, Calendar and Gmail for the tools your workspace uses.
                  </p>
                </div>
              </div>

              <div>
                {googleUser ? (
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Authenticated
                      </div>
                      <div className="text-xs text-zinc-500 truncate max-w-[200px]">
                        {googleUser.email}
                      </div>
                    </div>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={handleGoogleDisconnect}
                      className="text-xs text-red-600 dark:text-red-400 border-red-500/20 hover:bg-red-500/10"
                    >
                      Disconnect
                    </Button>
                  </div>
                ) : (
                  <Button 
                    onClick={handleGoogleConnect} 
                    disabled={isGoogleLoading || !isGoogleWorkspaceConfigured}
                    className="bg-accent hover:bg-accent/85 text-black text-xs shadow-sm font-medium"
                  >
                    <Key className="w-3.5 h-3.5 mr-1.5" />
                    {!isGoogleWorkspaceConfigured ? 'Not configured' : isGoogleLoading ? 'Connecting...' : 'Connect Google Workspace'}
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-4 pt-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Drive Conduit */}
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-amber-500" />
                      Google Drive Cloud
                    </span>
                    <Badge variant={googleUser ? "active" : "neutral"}>
                      {googleUser ? "Active Scope" : isGoogleWorkspaceConfigured ? "Disconnected" : "Not configured"}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Stores generated contractor proposals, Core Web Vitals audit exports, and SLA agreements in client folders.
                  </p>
                </div>

                {/* Calendar Conduit */}
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-blue-500" />
                      Google Calendar
                    </span>
                    <Badge variant={googleUser ? "active" : "neutral"}>
                      {googleUser ? "Active Scope" : "Disconnected"}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Reads upcoming events so you can review availability. Automatic appointment creation and lead-triggered scheduling are not connected yet.
                  </p>
                </div>

                {/* Gmail Conduit */}
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-red-500" />
                      Gmail API
                    </span>
                    <Badge variant={googleUser ? "active" : "neutral"}>
                      {googleUser ? "Active Scope" : "Disconnected"}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Gmail API sending is available for explicit, user-triggered messages. Prospect outreach and password-reset delivery are not yet routed through Gmail.
                  </p>
                </div>
              </div>

              {googleUser && (
                <div className="mt-4 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/30 space-y-3">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">Gmail API send test</h4>
                    <p className="text-[11px] text-zinc-500 mt-1">Sends one clearly identified test email only when you press the button. It does not send prospect outreach or password resets.</p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      value={gmailTestRecipient}
                      onChange={(e) => setGmailTestRecipient(e.target.value)}
                      placeholder="recipient@example.com"
                      aria-label="Gmail test recipient"
                      className="flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg py-2 px-3 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                    <Button onClick={handleSendGmailTest} disabled={isSendingGmailTest || !googleToken || !gmailTestRecipient.trim()} className="text-xs bg-red-600 hover:bg-red-700 text-white">
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      {isSendingGmailTest ? 'Sending...' : 'Send Gmail Test'}
                    </Button>
                  </div>
                  {gmailTestResult && <p role="status" className="text-xs text-zinc-600 dark:text-zinc-300 break-all">{gmailTestResult}</p>}
                </div>
              )}

              {/* Interactive Calendar Preview if connected */}
              {googleUser && (
                <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Live Calendar Synchronization Test
                    </h4>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={handleCheckCalendar}
                      disabled={isLoadingEvents}
                      className="text-xs h-8"
                    >
                      <RefreshCw className={`w-3 h-3 mr-1.5 ${isLoadingEvents ? 'animate-spin' : ''}`} />
                      Fetch Upcoming Google Events
                    </Button>
                  </div>

                  {calendarEvents.length > 0 ? (
                    <div className="space-y-2">
                      {calendarEvents.map(evt => (
                        <div key={evt.id} className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">{evt.summary}</span>
                            <div className="text-zinc-500 text-[11px] mt-0.5">
                              {evt.start?.dateTime ? new Date(evt.start.dateTime).toLocaleString() : evt.start?.date}
                            </div>
                          </div>
                          {evt.htmlLink && (
                            <a href={evt.htmlLink} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline flex items-center gap-1">
                              View <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-400 text-xs">
                      Click "Fetch Upcoming Google Events" to verify live calendar read authorization.
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>

          {/* Email Dispatch & Password Reset Delivery Configuration Card */}
          <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5">
            <div className="flex items-center gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Mail className="w-6 h-6" />              </div>
              <div>                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Production Email Dispatch & Password Reset Delivery
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Configure your email delivery gateway to send password reset links and customer notifications directly to inboxes.
                </p>
              </div>
            </div>

            <div className="space-y-6 pt-4">
              {/* Buyer Handover Guide Callout */}              <div className="p-4 rounded-xl bg-blue-500/5 border border-blue-500/20 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider font-mono">
                  <ShieldCheck className="w-4 h-4" />
                  Buyer / New Owner Setup Guide: Real Email API Integration
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  For production password-reset delivery, HAL currently uses Resend when its API key is configured. Google Workspace is a separate manual Gmail-send connector and is not yet wired into password-reset delivery.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="p-3 bg-white dark:bg-zinc-800/80 rounded-lg border border-zinc-200 dark:border-zinc-700/60 space-y-1">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 block">Google Workspace (manual Gmail sends)</span>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Connect Google Workspace to authorize Gmail sending. The connector includes a manual test-send action; automated password resets and prospect campaigns are not routed through Gmail.
                    </p>
                  </div>
                  <div className="p-3 bg-white dark:bg-zinc-800/80 rounded-lg border border-zinc-200 dark:border-zinc-700/60 space-y-1">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 block">Resend (transactional email)</span>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Create an account at Resend.com, generate an API key (re_...), and paste it below. HAL will automatically use high-reputation transactional delivery for all reset requests.
                    </p>
                  </div>
                </div>
              </div>

              {/* Resend API Key Configuration */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 font-mono uppercase text-[11px]">
                    Resend API Key (RESEND_API_KEY)
                  </label>
                  <input
                    type="password"
                    value={resendApiKey}
                    onChange={(e) => setResendApiKey(e.target.value)}
                    placeholder="re_123456789_abcdef..."
                    className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg py-2 px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <Button
                    onClick={handleSaveResendKey}
                    disabled={isSavingEmailKey}
                    className="w-full text-xs h-9 bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold"
                  >
                    {isSavingEmailKey ? 'Saving...' : 'Save Email Key'}
                  </Button>
                </div>
              </div>

              {/* Test Live Password Reset Dispatch Tool */}
              <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 font-mono uppercase text-[11px]">
                    Dispatch Live Password Reset Test
                  </label>
                  <span className="text-[11px] text-zinc-500 font-mono">
                    Tests real email delivery &amp; link generation
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  <div className="md:col-span-2 space-y-1.5">
                    <input
                      type="email"
                      value={testEmailAddress}
                      onChange={(e) => setTestEmailAddress(e.target.value)}
                      placeholder="owner@yourcompany.com"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg py-2 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <Button
                      onClick={handleSendTestResetEmail}
                      disabled={isSendingTestEmail}
                      className="w-full text-xs h-9 bg-accent hover:bg-accent/85 text-black font-semibold"
                    >
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      {isSendingTestEmail ? 'Dispatching...' : 'Send Test Reset Email'}
                    </Button>
                  </div>
                </div>

                {/* Test Output Box */}
                {testEmailResult && (
                  <div className={`p-4 rounded-xl border text-xs space-y-2 ${testEmailResult.success ? 'bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200 dark:border-zinc-700' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
                    <div className="flex items-center gap-2 font-bold font-mono">
                      {testEmailResult.emailDispatched ? (
                        <span className="text-emerald-500 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          Email Dispatched Directly to Inbox!
                        </span>
                      ) : (
                        <span className="text-blue-500 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4" />
                          Production Reset Link Ready
                        </span>
                      )}
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {testEmailResult.message}
                    </p>
                    {testEmailResult.resetUrl && (
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-2">
                        <span className="text-[11px] font-mono text-zinc-400 shrink-0">Clickable Link:</span>
                        <a
                          href={testEmailResult.resetUrl}
                          className="text-blue-600 dark:text-blue-400 font-mono text-xs hover:underline break-all"
                        >
                          {testEmailResult.resetUrl}
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ─── TAB 2: TWO-WAY INBOUND (WHATSAPP & SMS) ───────────────────────── */}
      {activeTab === 'communications' && (
        <div className="space-y-6">
          <CommunicationsSetupPanel />
          <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5">
            <div className="flex items-center gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Inbound Messaging Webhooks
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Inbound webhook support is present in the code; provider signatures, event processing, and live alerts require end-to-end verification.
                </p>
              </div>
            </div>

            <div className="space-y-6 pt-4">
              {/* Webhook URLs */}
              <div className="space-y-3">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Inbound webhook endpoints (provider signature validation required)
                </label>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        WhatsApp Inbound Webhook
                      </span>
                      <button 
                        onClick={() => handleCopyUrl('/api/outreach/whatsapp/webhook')}
                        className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center gap-1"
                      >
                        {copiedUrl === '/api/outreach/whatsapp/webhook' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy URL
                      </button>
                    </div>
                    <code className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 break-all block">
                      {window.location.origin}/api/outreach/whatsapp/webhook
                    </code>
                    <p className="mt-2 text-[10px] text-amber-700 dark:text-amber-300">
                      Signature validation and tenant routing are implemented. Save this workspace's Meta token and register its phone-number ID with POST /api/outreach/whatsapp/connect-number before enabling the Meta webhook.
                    </p>
                  </div>

                  <div className="p-3 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5" />
                        SMS Inbound Webhook
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500">CONFIG REQUIRED</span>
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      Signed Twilio inbound STOP handling and delivery callbacks are implemented. Register this workspace's sender with POST /api/outreach/sms/connect-number and configure the HTTPS inbound/status callback URLs. Live sends require recorded lead consent.
                    </p>
                  </div>
                </div>
              </div>

              {/* Interactive Inbound Simulator */}
              <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-50/20 dark:bg-emerald-950/10 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      Live Inbound Webhook Simulator
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Test receiving a contractor response. Watch HAL advance the CRM stage to "contacted" and fire an immediate real-time alert.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSimulatedChannel('whatsapp')}
                      className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                        simulatedChannel === 'whatsapp' 
                          ? 'bg-emerald-600 text-white' 
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      WhatsApp
                    </button>
                    <button
                      onClick={() => setSimulatedChannel('sms')}
                      className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                        simulatedChannel === 'sms' 
                          ? 'bg-blue-600 text-white' 
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      SMS
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                      Target Lead
                    </label>
                    <select
                      value={selectedLeadId}
                      onChange={(e) => {
                        setSelectedLeadId(e.target.value);
                        const match = leadsList.find(l => l.id === e.target.value);
                        if (match && match.phone) {
                          setSimulatedFromPhone(match.phone);
                        }
                      }}
                      className="w-full text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-zinc-800 dark:text-zinc-200"
                    >
                      {leadsList.map(l => (
                        <option key={l.id} value={l.id}>
                          {l.businessName} ({l.city} - {l.phone || 'No Phone'}) - Current: {l.status}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                      Sender Phone
                    </label>
                    <input
                      type="text"
                      value={simulatedFromPhone}
                      onChange={(e) => setSimulatedFromPhone(e.target.value)}
                      className="w-full text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-zinc-800 dark:text-zinc-200"
                      placeholder="+14035550192"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                    Incoming Message Body
                  </label>
                  <textarea
                    value={simulatedMessage}
                    onChange={(e) => setSimulatedMessage(e.target.value)}
                    rows={2}
                    className="w-full text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2.5 text-zinc-800 dark:text-zinc-200"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    onClick={handleSimulateInboundWebhook}
                    disabled={isSimulating}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                  >
                    <Send className="w-3.5 h-3.5 mr-1.5" />
                    {isSimulating ? 'Simulating Ingest...' : `Dispatch Inbound ${simulatedChannel.toUpperCase()} Test`}
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ─── TAB 3: META & INSTAGRAM ADS ───────────────────────────────────── */}
      {activeTab === 'meta' && (
        <div className="space-y-6">
          <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5">
            <div className="flex items-center gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              <div className="p-2.5 rounded-xl bg-accent/10 text-accent">
                <ProviderBrandIcon brand="meta" label="Meta" className="h-10 w-10" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Meta & Instagram Marketing API Conduit
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Connects directly to your Meta Business Manager Ad Account using an authentic System User Access Token.
                </p>
              </div>
            </div>

            <div className="space-y-4 pt-4">
              <div className="p-3.5 rounded-lg border border-blue-500/20 bg-blue-50/20 dark:bg-blue-950/10 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">How to connect:</strong> Generate a long-lived System User token in your <a href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">Meta Business Suite</a> with <code>ads_read</code> and <code>ads_management</code> permissions. HAL stores the token in its encrypted credential vault. Provider connectivity is not currently verified from this screen.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                    Meta System User Access Token
                  </label>
                  <input
                    type="password"
                    value={metaToken}
                    onChange={(e) => setMetaToken(e.target.value)}
                    placeholder="EAAB..."
                    className="w-full text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-zinc-800 dark:text-zinc-200 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                    Meta Ad Account ID
                  </label>
                  <input
                    type="text"
                    value={metaAdAccountId}
                    onChange={(e) => setMetaAdAccountId(e.target.value)}
                    placeholder="act_1234567890"
                    className="w-full text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-zinc-800 dark:text-zinc-200 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">                  <Badge variant={metaStatus === 'error' ? 'danger' : 'neutral'}>
                    {metaStatus === 'configured' ? 'Saved · unverified' : metaStatus === 'error' ? 'Save failed' : 'Not configured'}
                  </Badge>                </div>

                <Button
                  onClick={handleSaveMetaCredentials}
                  disabled={isTestingMeta}
                  className="bg-accent hover:bg-accent/85 text-black text-xs font-medium"
                >
                  <Key className="w-3.5 h-3.5 mr-1.5" />
                  {isTestingMeta ? 'Saving securely...' : 'Save credentials'}                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ─── TAB 4: ACTIVE CORE INFRASTRUCTURE ──────────────────────────────── */}
      {activeTab === 'infrastructure' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* PostgreSQL */}
            <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      PostgreSQL Database
                    </h4>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Database version, schema inventory, and connection status have not been checked here.
                    </p>
                  </div>
                </div>
                <Badge variant="neutral">
                  Not checked
                </Badge>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between text-xs text-zinc-500">
                <span>Latency: not measured</span>
                <span>Schema and access controls require live verification</span>
              </div>
            </Card>

            {/* Cryptographic Ledger */}
            <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Merkle Ledger & AES-256 PII Vault
                    </h4>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Ledger implementation is present; live integrity and encryption configuration must be verified.
                    </p>
                  </div>
                </div>
                <Badge variant="neutral">
                  Not verified
                </Badge>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between text-xs text-zinc-500">
                <span>Ledger sequence: not checked</span>
                <span>Audit blocks: not verified</span>
              </div>
            </Card>

            {/* Google Gemini */}
            <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Google Gemini integration
                    </h4>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      AI provider status depends on configured credentials and a successful live request.
                    </p>
                  </div>
                </div>
                <Badge variant="neutral">
                  Status not checked
                </Badge>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between text-xs text-zinc-500">
                <span>Model: configured at runtime</span>
                <span>Search grounding: not verified</span>
              </div>
            </Card>

            {/* Territory Harvest Engine */}
            <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    <Radio className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Territory Intelligence Harvest Engine
                    </h4>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Website and public-review enrichment requires provider data and separate verification.
                    </p>
                  </div>
                </div>
                <Badge variant="neutral">
                  Lead verification not run
                </Badge>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between text-xs text-zinc-500">
                <span>Seed status: not checked</span>
                <span>Coverage: depends on search scope</span>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}