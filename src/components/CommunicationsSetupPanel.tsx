import { apiFetch } from '../lib/apiClient';
import React, { useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { Card } from './ui/Card';

type Channel = 'email' | 'sms' | 'whatsapp';
type ConsentStatus = 'opted_in' | 'opted_out';

interface CommunicationSettings {
  timezone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  allowSundaySends: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
}

const DEFAULT_SETTINGS: CommunicationSettings = {
  timezone: 'UTC',
  quietHoursStart: '20:00',
  quietHoursEnd: '08:00',
  allowSundaySends: false,
  emailEnabled: true,
  smsEnabled: false,
  whatsappEnabled: false,
};

export function CommunicationsSetupPanel() {
  const { toast } = useToast();
  const [metaPhoneNumberId, setMetaPhoneNumberId] = useState('');
  const [whatsappAccessToken, setWhatsappAccessToken] = useState('');
  const [twilioAccountSid, setTwilioAccountSid] = useState('');
  const [twilioAuthToken, setTwilioAuthToken] = useState('');
  const [twilioPhoneNumber, setTwilioPhoneNumber] = useState('');
  const [resendSenderEmail, setResendSenderEmail] = useState('');
  const [resendSenderName, setResendSenderName] = useState('');
  const [leadId, setLeadId] = useState('');
  const [consentChannel, setConsentChannel] = useState<Channel>('sms');
  const [consentStatus, setConsentStatus] = useState<ConsentStatus>('opted_in');
  const [consentSource, setConsentSource] = useState<'written' | 'verbal' | 'web_form'>('written');
  const [consentEvidence, setConsentEvidence] = useState('');
  const [settings, setSettings] = useState<CommunicationSettings>(DEFAULT_SETTINGS);
  const [settingsReady, setSettingsReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [channelStatus, setChannelStatus] = useState<any>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const token = () => localStorage.getItem('token') || localStorage.getItem('halbiz_auth_token') || '';

  const request = async (path: string, method: 'GET' | 'POST', payload?: Record<string, string | boolean>) => {
    const authToken = token();
    if (!authToken) throw new Error('Sign in again before configuring communications.');
    const response = await apiFetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
    return result;
  };

  const refreshChannelStatus = async () => {
    setStatusLoading(true);
    try {
      const result = await request('/api/outreach/bridges/status', 'GET');
      if (!result.success || !result.bridges) {
        throw new Error(result.error || 'Communications readiness could not be loaded.');
      }
      setChannelStatus(result.bridges);
      // Restore non-secret sender metadata only. Credentials stay server-side.
      setMetaPhoneNumberId(result.bridges?.whatsapp?.phoneNumberId || '');
      setTwilioPhoneNumber(result.bridges?.sms?.virtualNumber || '');
      setResendSenderEmail(result.bridges?.email?.senderEmail || '');
      setResendSenderName(result.bridges?.email?.senderName || '');
    } catch (error: any) {
      setChannelStatus({ error: error?.message || 'Communications readiness is unavailable.' });
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    void refreshChannelStatus();
  }, []);

  const saveEmailSender = async () => {
    setBusy('email');
    try {
      const authToken = token();
      const response = await apiFetch('/api/outreach/bridges/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          channel: 'email',
          settings: {
            provider: 'resend',
            senderEmail: resendSenderEmail.trim(),
            senderName: resendSenderName.trim(),
            enabled: true
          }
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The email sender could not be saved.');
      await refreshChannelStatus();
      toast({
        variant: 'success',
        title: 'Email sender saved',
        description: 'Sender details are encrypted. Resend still requires a saved API key and a successful provider-backed send before delivery is considered verified.'
      });
    } catch (error: any) {
      toast({ variant: 'danger', title: 'Email sender not saved', description: error?.message || 'The sender details could not be saved.' });
    } finally {
      setBusy(null);
    }
  };


  useEffect(() => {
    let active = true;
    void request('/api/outreach/communications/settings', 'GET')
      .then(result => {
        if (active && result.settings) {
          setSettings({ ...DEFAULT_SETTINGS, ...result.settings, whatsappEnabled: false });
          setSettingsReady(true);
        }
      })
      .catch(error => {
        if (active) toast({ variant: 'danger', title: 'Communications settings unavailable', description: error?.message || 'Could not load settings.' });
      });
    return () => { active = false; };
  }, []);

  const run = async (
    key: string,
    path: string,
    payload: Record<string, string | boolean>,
    success: string
  ) => {
    setBusy(key);
    try {
      await request(path, 'POST', payload);
      await refreshChannelStatus();
      toast({ variant: 'success', title: success, description: 'The request completed successfully.' });
    } catch (error: any) {
      toast({ variant: 'danger', title: 'Configuration not completed', description: error?.message || 'Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const updateSettings = (patch: Partial<CommunicationSettings>) => {
    setSettings(current => ({ ...current, ...patch }));
  };

  const fieldClass = 'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100';
  const buttonClass = 'rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-2 text-sm font-semibold text-white dark:text-zinc-900 disabled:opacity-50';
  const labelClass = 'block text-xs font-semibold text-zinc-700 dark:text-zinc-300';

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Workspace communications</h3>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Provider tokens must first be saved in this workspace's encrypted connector settings. This panel never asks you to paste secrets here.
        </p>
      </div>

      <section className="space-y-3">
        <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Sending window</h4>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1">
            <span className={labelClass}>Workspace timezone (IANA)</span>
            <input className={fieldClass} value={settings.timezone} onChange={event => updateSettings({ timezone: event.target.value })} placeholder="Africa/Kampala" />
          </label>
          <label className="space-y-1">
            <span className={labelClass}>Quiet hours start</span>
            <input className={fieldClass} type="time" value={settings.quietHoursStart} onChange={event => updateSettings({ quietHoursStart: event.target.value })} />
          </label>
          <label className="space-y-1">
            <span className={labelClass}>Quiet hours end</span>
            <input className={fieldClass} type="time" value={settings.quietHoursEnd} onChange={event => updateSettings({ quietHoursEnd: event.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <input type="checkbox" checked={settings.allowSundaySends} onChange={event => updateSettings({ allowSundaySends: event.target.checked })} />
            Allow Sunday sends
          </label>
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-zinc-700 dark:text-zinc-300">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={settings.emailEnabled} onChange={event => updateSettings({ emailEnabled: event.target.checked })} />
            Email enabled
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={settings.smsEnabled} onChange={event => updateSettings({ smsEnabled: event.target.checked })} />
            SMS enabled (requires verified Twilio sender)
          </label>
        </div>
        <p className="text-[11px] text-zinc-500">Messages outside this window are deferred. The default timezone is UTC until you set the workspace's local timezone.</p>
        <button
          className={buttonClass}
          disabled={busy !== null || !settingsReady}
          onClick={() => void run('settings', '/api/outreach/communications/settings', {
            timezone: settings.timezone,
            quietHoursStart: settings.quietHoursStart,
            quietHoursEnd: settings.quietHoursEnd,
            allowSundaySends: settings.allowSundaySends,
            emailEnabled: settings.emailEnabled,
            smsEnabled: settings.smsEnabled,
            whatsappEnabled: false,
          }, 'Sending window saved')}
        >
          {busy === 'settings' ? 'Saving…' : 'Save communications settings'}
        </button>
      </section>

      <div className="my-5 border-t border-zinc-100 dark:border-zinc-800" />

      <div className="grid gap-5 md:grid-cols-2">
        <form className="space-y-2" onSubmit={event => { event.preventDefault(); void run('meta', '/api/outreach/whatsapp/connect-number', { phoneNumberId: metaPhoneNumberId.trim() }, 'WhatsApp inbound number verified'); }}>
          <label className={labelClass}>Meta WhatsApp phone-number ID</label>
          <input className={fieldClass} value={metaPhoneNumberId} onChange={event => setMetaPhoneNumberId(event.target.value)} placeholder="Numeric Meta phone-number ID" required />
          <button className={buttonClass} disabled={busy !== null || !metaPhoneNumberId.trim()} type="submit">{busy === 'meta' ? 'Verifying…' : 'Verify inbound number'}</button>
          <p className="text-[11px] text-zinc-500">This registers inbound tenant routing. WhatsApp outbound is not available yet.</p>
        </form>
        {channelStatus?.whatsapp?.accessToken && channelStatus?.whatsapp?.phoneNumberId && (
          <button
            type="button"
            className={buttonClass}
            disabled={busy !== null}
            onClick={() => void run('whatsapp-saved-verification', '/api/outreach/whatsapp/connect-number', { phoneNumberId: metaPhoneNumberId.trim() }, 'Saved WhatsApp credentials verified')}
          >
            {busy === 'whatsapp-saved-verification' ? 'Verifying saved number…' : 'Verify saved WhatsApp number'}
          </button>
        )}

        <form className="space-y-2" onSubmit={event => { event.preventDefault(); void run('twilio', '/api/outreach/sms/connect-number', { phoneNumber: twilioPhoneNumber.trim() }, 'Twilio sender verified'); }}>
          <label className={labelClass}>Twilio sender number (E.164)</label>
          <input className={fieldClass} value={twilioPhoneNumber} onChange={event => setTwilioPhoneNumber(event.target.value)} placeholder="+15551234567" required />
          <button className={buttonClass} disabled={busy !== null || !twilioPhoneNumber.trim()} type="submit">{busy === 'twilio' ? 'Verifying…' : 'Verify Twilio sender'}</button>
          <p className="text-[11px] text-zinc-500">Twilio checks that the sender number belongs to this workspace before SMS can be enabled.</p>
        </form>
        {channelStatus?.sms?.accountSid && channelStatus?.sms?.authToken && channelStatus?.sms?.virtualNumber && (
          <button
            type="button"
            className={buttonClass}
            disabled={busy !== null}
            onClick={() => void run('sms-saved-verification', '/api/outreach/sms/connect-number', { phoneNumber: twilioPhoneNumber.trim() }, 'Saved Twilio credentials verified')}
          >
            {busy === 'sms-saved-verification' ? 'Verifying saved sender…' : 'Verify saved Twilio sender'}
          </button>
        )}
      </div>

      <form className="mt-5 grid gap-3 md:grid-cols-[1fr_1fr_auto]" onSubmit={event => { event.preventDefault(); void saveEmailSender(); }}>
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Resend sender email</label>
          <input type="email" className={fieldClass} value={resendSenderEmail} onChange={event => setResendSenderEmail(event.target.value)} placeholder="mail@yourdomain.com" required />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Sender name</label>
          <input className={fieldClass} value={resendSenderName} onChange={event => setResendSenderName(event.target.value)} placeholder="Your business name" maxLength={120} />
        </div>
        <div className="flex items-end">
          <button className={buttonClass} disabled={busy !== null || !resendSenderEmail.trim()} type="submit">{busy === 'email' ? 'Saving…' : 'Save email sender'}</button>
        </div>
      </form>

      <div className="mt-5 border-t border-zinc-100 dark:border-zinc-800 pt-4">
        <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Lead communication permission</h4>
        <p className="mt-1 mb-3 text-[11px] text-zinc-500">Record opt-in only after the recipient has actually consented. Evidence is encrypted at rest; this operator attestation is not independent proof.</p>
        <form className="grid gap-2 md:grid-cols-2" onSubmit={event => {
          event.preventDefault();
          void run('consent', '/api/outreach/communications/consent', {
            leadId: leadId.trim(), channel: consentChannel, status: consentStatus,
            source: consentSource, evidence: consentEvidence.trim()
          }, 'Communication permission recorded');
        }}>
          <input className={fieldClass} value={leadId} onChange={event => setLeadId(event.target.value)} placeholder="Saved lead ID" required />
          <select className={fieldClass} value={consentChannel} onChange={event => setConsentChannel(event.target.value as Channel)}>
            <option value="email">Email</option>
            <option value="sms">SMS</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
          <select className={fieldClass} value={consentStatus} onChange={event => setConsentStatus(event.target.value as ConsentStatus)}>
            <option value="opted_in">Recipient opted in</option>
            <option value="opted_out">Recipient opted out</option>
          </select>
          <select className={fieldClass} value={consentSource} onChange={event => setConsentSource(event.target.value as 'written' | 'verbal' | 'web_form')}>
            <option value="written">Written consent</option>
            <option value="verbal">Verbal consent</option>
            <option value="web_form">Web form consent</option>
          </select>
          <input className={fieldClass} value={consentEvidence} onChange={event => setConsentEvidence(event.target.value)} placeholder="Evidence note (min. 8 characters)" minLength={8} maxLength={2000} required />
          <button className={buttonClass} disabled={busy !== null || !leadId.trim() || consentEvidence.trim().length < 8} type="submit">
            {busy === 'consent' ? 'Saving…' : 'Save permission'}
          </button>
        </form>
      </div>
    </Card>
  );
}
