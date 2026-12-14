import React, { useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { Card } from './ui/Card';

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
  const [consentStatus, setConsentStatus] = useState<'opted_in' | 'opted_out'>('opted_in');
  const [consentSource, setConsentSource] = useState<'written' | 'verbal' | 'web_form'>('written');
  const [consentEvidence, setConsentEvidence] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [channelStatus, setChannelStatus] = useState<any>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const refreshChannelStatus = async () => {
    setStatusLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('halbiz_auth_token') || '';
      if (!token) throw new Error('Sign in to inspect communications setup.');
      const response = await fetch('/api/outreach/bridges/status', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.bridges) {
        throw new Error(result.error || 'Communications readiness could not be loaded.');
      }
      setChannelStatus(result.bridges);
      // Only restore non-secret metadata. Provider tokens remain masked and
      // are never copied back into client state.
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

  const post = async (path: string, payload: Record<string, unknown>) => {
    const token = localStorage.getItem('token') || localStorage.getItem('halbiz_auth_token') || '';
    if (!token) throw new Error('Sign in again before configuring communications.');
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
    return result;
  };

  const run = async (key: string, path: string, payload: Record<string, string>, success: string) => {
    setBusy(key);
    try {
      await post(path, payload);
      await refreshChannelStatus();
      toast({ variant: 'success', title: success, description: 'The request completed successfully.' });
    } catch (error: any) {
      toast({ variant: 'danger', title: 'Configuration not completed', description: error?.message || 'Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const saveBridgeAndVerify = async (
    key: string,
    channel: 'whatsapp' | 'sms',
    settings: Record<string, unknown>,
    verifyPath: string,
    verifyPayload: Record<string, unknown>,
    clearSecrets: () => void,
    successTitle: string
  ) => {
    setBusy(key);
    try {
      await post('/api/outreach/bridges/configure', { channel, settings });
      clearSecrets();
      try {
        await post(verifyPath, verifyPayload);
        await refreshChannelStatus();
        toast({ variant: 'success', title: successTitle, description: 'Credentials were saved encrypted and the provider verified ownership of this sender.' });
      } catch (verificationError: any) {
        await refreshChannelStatus();
        toast({
          variant: 'warning',
          title: 'Credentials saved; verification incomplete',
          description: verificationError?.message || 'The encrypted settings were saved, but the provider did not verify the sender. Review the readiness status and retry verification.'
        });
      }
    } catch (error: any) {
      toast({ variant: 'danger', title: 'Credentials not saved', description: error?.message || 'The encrypted settings could not be saved.' });
    } finally {
      setBusy(null);
    }
  };

  const saveEmailSender = async () => {
    setBusy('email');
    try {
      await post('/api/outreach/bridges/configure', {
        channel: 'email',
        settings: {
          provider: 'resend',
          senderEmail: resendSenderEmail.trim(),
          senderName: resendSenderName.trim(),
          enabled: true
        }
      });
      await refreshChannelStatus();
      toast({
        variant: 'success',
        title: 'Email sender saved',
        description: 'Sender details are encrypted. Resend still needs a saved API key and a successful provider-backed send before delivery can be considered verified.'
      });
    } catch (error: any) {
      toast({ variant: 'danger', title: 'Email sender not saved', description: error?.message || 'The sender details could not be saved.' });
    } finally {
      setBusy(null);
    }
  };

  const fieldClass = 'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100';
  const buttonClass = 'rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-2 text-sm font-semibold text-white dark:text-zinc-900 disabled:opacity-50';

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Workspace channel setup</h3>
        <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">Changing provider credentials and sender ownership requires a workspace administrator.</p>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Credentials entered here are sent over your authenticated session and encrypted server-side. Secrets are cleared from the form after saving and are never returned by the API.</p>
      </div>
      <div className="mb-4 rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Current channel readiness</span>
          <button type="button" onClick={() => void refreshChannelStatus()} disabled={statusLoading} className="text-[11px] font-medium text-blue-600 dark:text-blue-400 disabled:opacity-50">
            {statusLoading ? 'Checking…' : 'Refresh status'}
          </button>
        </div>
        {channelStatus?.error ? (
          <p role="status" className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">{channelStatus.error}</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">WhatsApp inbound</span>
                <span className="text-[10px] font-mono text-zinc-500">{channelStatus?.whatsapp?.status || (statusLoading ? 'CHECKING' : 'UNKNOWN')}</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {channelStatus?.whatsapp?.liveInboundSupported
                  ? 'Signed inbound routing is configured. Meta webhook subscription and a real inbound event still need verification.'
                  : channelStatus?.whatsapp?.status === 'phone_number_mapping_required'
                    ? 'Save the workspace Meta token and verify its phone-number ID before inbound events can be assigned.'
                    : channelStatus?.whatsapp?.status === 'webhook_secret_required'
                      ? 'The workspace number is mapped; the Meta app secret and webhook verify token are still required.'
                      : 'Workspace Meta credentials are not configured.'}
                {' '}Outbound WhatsApp sending is not available.
              </p>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">Resend email</span>
                <span className="text-[10px] font-mono text-zinc-500">{channelStatus?.email?.status || (statusLoading ? 'CHECKING' : 'UNKNOWN')}</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {channelStatus?.email?.liveDispatchSupported
                  ? `Sender ${channelStatus.email.senderEmail} is configured. Provider submission and recipient delivery are tracked separately.`
                  : 'Save a Resend API key in Integration credentials and set a verified sender address here.'}
              </p>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">Twilio SMS</span>
                <span className="text-[10px] font-mono text-zinc-500">{channelStatus?.sms?.status || (statusLoading ? 'CHECKING' : 'UNKNOWN')}</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                {channelStatus?.sms?.liveDispatchSupported
                  ? 'The sender and HTTPS callbacks are configured. Each live message still requires a saved lead, verified eligibility and current recorded consent; submission is not delivery.'
                  : channelStatus?.sms?.status === 'sender_verification_required'
                    ? 'Credentials are configured, but this workspace sender number has not been verified.'
                    : channelStatus?.sms?.status === 'https_webhooks_required'
                      ? 'The sender is verified; the HTTPS inbound and status callback URLs are still required.'
                      : 'Twilio Account SID, auth token and sender number are not fully configured.'}
              </p>
            </div>
          </div>
        )}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <form className="space-y-2" onSubmit={event => {
          event.preventDefault();
          void saveBridgeAndVerify(
            'whatsapp',
            'whatsapp',
            { accessToken: whatsappAccessToken.trim(), phoneNumberId: metaPhoneNumberId.trim(), enabled: true },
            '/api/outreach/whatsapp/connect-number',
            { phoneNumberId: metaPhoneNumberId.trim() },
            () => setWhatsappAccessToken(''),
            'WhatsApp number verified'
          );
        }}>
          <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">WhatsApp inbound credentials</h4>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Meta system-user access token</label>
          <input type="password" autoComplete="new-password" className={fieldClass} value={whatsappAccessToken} onChange={event => setWhatsappAccessToken(event.target.value)} placeholder="Paste workspace Meta token" required />
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">WhatsApp phone-number ID</label>
          <input className={fieldClass} value={metaPhoneNumberId} onChange={event => setMetaPhoneNumberId(event.target.value)} placeholder="Numeric Meta phone-number ID" required />
          <button className={buttonClass} disabled={busy !== null || !whatsappAccessToken.trim() || !metaPhoneNumberId.trim()} type="submit">{busy === 'whatsapp' ? 'Saving and verifying…' : 'Save and verify number'}</button>
          <p className="text-[11px] text-zinc-500">The token is encrypted server-side. Signed inbound also requires the deployment Meta app secret and verify token. WhatsApp outbound remains unavailable.</p>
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

        <form className="space-y-2" onSubmit={event => {
          event.preventDefault();
          void saveBridgeAndVerify(
            'sms',
            'sms',
            { provider: 'twilio', accountSid: twilioAccountSid.trim(), authToken: twilioAuthToken.trim(), virtualNumber: twilioPhoneNumber.trim(), enabled: true },
            '/api/outreach/sms/connect-number',
            { phoneNumber: twilioPhoneNumber.trim() },
            () => { setTwilioAccountSid(''); setTwilioAuthToken(''); },
            'Twilio sender verified'
          );
        }}>
          <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Twilio SMS credentials</h4>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Account SID</label>
          <input className={fieldClass} value={twilioAccountSid} onChange={event => setTwilioAccountSid(event.target.value)} placeholder="AC…" autoComplete="off" required />
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Auth token</label>
          <input type="password" autoComplete="new-password" className={fieldClass} value={twilioAuthToken} onChange={event => setTwilioAuthToken(event.target.value)} placeholder="Twilio auth token" required />
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Sender number (E.164)</label>
          <input className={fieldClass} value={twilioPhoneNumber} onChange={event => setTwilioPhoneNumber(event.target.value)} placeholder="+15551234567" required />
          <button className={buttonClass} disabled={busy !== null || !twilioAccountSid.trim() || !twilioAuthToken.trim() || !twilioPhoneNumber.trim()} type="submit">{busy === 'sms' ? 'Saving and verifying…' : 'Save and verify sender'}</button>
          <p className="text-[11px] text-zinc-500">Credentials are encrypted. A verified sender and HTTPS inbound/status callback URLs are still required before live SMS can be submitted; every send also requires recorded consent.</p>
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
        <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">SMS consent record</h4>
        <p className="mt-1 mb-3 text-[11px] text-zinc-500">Record opt-in only after the recipient has actually consented. The evidence note is encrypted; this is an operator attestation, not independent proof.</p>
        <form className="grid gap-2 md:grid-cols-2" onSubmit={event => { event.preventDefault(); void run('consent', '/api/outreach/sms/consent', { leadId: leadId.trim(), status: consentStatus, source: consentSource, evidence: consentEvidence.trim() }, 'SMS consent recorded'); }}>
          <input className={fieldClass} value={leadId} onChange={event => setLeadId(event.target.value)} placeholder="Saved lead ID" required />
          <select className={fieldClass} value={consentStatus} onChange={event => setConsentStatus(event.target.value as 'opted_in' | 'opted_out')}>
            <option value="opted_in">Recipient opted in</option>
            <option value="opted_out">Recipient opted out</option>
          </select>
          <select className={fieldClass} value={consentSource} onChange={event => setConsentSource(event.target.value as 'written' | 'verbal' | 'web_form')}>
            <option value="written">Written consent</option>
            <option value="verbal">Verbal consent</option>
            <option value="web_form">Web form consent</option>
          </select>
          <input className={fieldClass} value={consentEvidence} onChange={event => setConsentEvidence(event.target.value)} placeholder="Evidence note (min. 8 characters)" minLength={8} maxLength={2000} required />
          <button className={buttonClass} disabled={busy !== null || !leadId.trim() || consentEvidence.trim().length < 8} type="submit">{busy === 'consent' ? 'Saving…' : 'Save consent record'}</button>
        </form>
      </div>
    </Card>
  );
}
