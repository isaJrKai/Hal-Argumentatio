import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const server = readFileSync(new URL('../../server.ts', import.meta.url), 'utf8');
const settingsPanel = readFileSync(new URL('../../src/components/SettingsPanel.tsx', import.meta.url), 'utf8');
const communicationsPanel = readFileSync(new URL('../../src/components/CommunicationsSetupPanel.tsx', import.meta.url), 'utf8');

describe('integration credential and sender setup', () => {
  it('restricts tenant secret writes and sender registration to workspace admins', () => {
    expect(server).toContain("app.post('/api/connectors/credentials', authenticate, requireRole('admin')");
    expect(server).toContain("app.post('/api/outreach/bridges/configure', authenticate, requireRole('admin')");
    expect(server).toContain("app.post('/api/outreach/whatsapp/connect-number', authenticate, requireRole('admin')");
    expect(server).toContain("app.post('/api/outreach/sms/connect-number', authenticate, requireRole('admin')");
  });

  it('does not allow credentials to be saved for inactive Stripe or SendGrid adapters', () => {
    const routeStart = server.indexOf("app.post('/api/connectors/credentials'");
    const routeEnd = server.indexOf("app.get('/api/connectors/health'", routeStart);
    const route = server.slice(routeStart, routeEnd);
    expect(route).not.toContain("'stripe'");
    expect(route).not.toContain("'sendgrid'");
    expect(settingsPanel).not.toContain("id: 'stripe'");
    expect(settingsPanel).not.toContain("id: 'sendgrid'");
  });

  it('provides encrypted setup controls for Resend, Twilio and WhatsApp', () => {
    expect(communicationsPanel).toContain("channel: 'email'");
    expect(communicationsPanel).toContain("await post('/api/outreach/bridges/configure', { channel, settings })");
    expect(communicationsPanel).toContain("'sms',\n            'sms',");
    expect(communicationsPanel).toContain("'whatsapp',\n            'whatsapp',");
    expect(communicationsPanel).toContain('accountSid: twilioAccountSid.trim()');
    expect(communicationsPanel).toContain('authToken: twilioAuthToken.trim()');
    expect(communicationsPanel).toContain('accessToken: whatsappAccessToken.trim()');
    expect(communicationsPanel).toContain('senderEmail: resendSenderEmail.trim()');
  });

  it('restores only non-secret setup metadata and can reverify saved provider credentials', () => {
    expect(communicationsPanel).toContain("setMetaPhoneNumberId(result.bridges?.whatsapp?.phoneNumberId || '')");
    expect(communicationsPanel).toContain("setTwilioPhoneNumber(result.bridges?.sms?.virtualNumber || '')");
    expect(communicationsPanel).toContain("setResendSenderEmail(result.bridges?.email?.senderEmail || '')");
    expect(communicationsPanel).toContain('Verify saved WhatsApp number');
    expect(communicationsPanel).toContain('Verify saved Twilio sender');
    expect(communicationsPanel).not.toContain("setWhatsappAccessToken(result.bridges");
    expect(communicationsPanel).not.toContain("setTwilioAuthToken(result.bridges");
  });

  it('does not accept legacy SMTP or duplicate bridge-stored Resend keys', () => {
    expect(server).not.toContain("smtpHost: process.env.SMTP_HOST");
    expect(server).not.toContain("smtpPassword: process.env.SMTP_PASSWORD");
    expect(server).not.toContain("smtpPort: process.env.SMTP_PORT");
    expect(server).not.toContain("email: ['senderEmail', 'senderName', 'smtpHost'");
    expect(server).toContain("email: ['senderEmail', 'senderName']");
    expect(server).toContain("for (const obsoleteKey of ['apiKey', 'smtpHost', 'smtpPort', 'smtpUser', 'smtpPassword'])");
    expect(server).toContain('delete existingChannelSettings[obsoleteKey]');
  });

  it('keeps WhatsApp outbound explicitly unsupported', () => {
    expect(communicationsPanel).toContain('WhatsApp outbound remains unavailable.');
    expect(server).toContain('liveOutboundSupported: whatsappReadiness.liveOutboundSupported');
  });
});
