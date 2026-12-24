import { describe, expect, it } from 'vitest';
import {
  evaluateTwilioReadiness,
  evaluateWhatsAppReadiness
} from '../../src/services/integrations/communicationsReadiness';

const TWILIO_ACCOUNT_SID = 'AC' + 'a'.repeat(32);

describe('communications integration readiness', () => {
  it('does not advertise Twilio without an account, auth token and E.164 sender', () => {
    const result = evaluateTwilioReadiness({
      provider: 'twilio',
      accountSid: TWILIO_ACCOUNT_SID,
      authToken: '',
      virtualNumber: '+15551234567',
      senderMappingVerified: true,
      inboundWebhookUrl: 'https://example.invalid/api/outreach/sms/webhook',
      statusCallbackUrl: 'https://example.invalid/api/outreach/sms/status'
    });

    expect(result).toMatchObject({
      configured: false,
      senderVerified: false,
      callbacksConfigured: true,
      liveDispatchSupported: false,
      status: 'not_configured'
    });
  });

  it('requires a workspace-owned sender mapping before enabling live SMS', () => {
    const result = evaluateTwilioReadiness({
      provider: 'twilio',
      accountSid: TWILIO_ACCOUNT_SID,
      authToken: 'unit-test-token',
      virtualNumber: '+15551234567',
      senderMappingVerified: false,
      inboundWebhookUrl: 'https://example.invalid/api/outreach/sms/webhook',
      statusCallbackUrl: 'https://example.invalid/api/outreach/sms/status'
    });

    expect(result).toMatchObject({
      configured: true,
      senderVerified: false,
      callbacksConfigured: true,
      liveDispatchSupported: false,
      status: 'sender_verification_required'
    });
  });

  it('requires both HTTPS callbacks and reports configured but unverified when ready', () => {
    const missingCallback = evaluateTwilioReadiness({
      provider: 'twilio',
      accountSid: TWILIO_ACCOUNT_SID,
      authToken: 'unit-test-token',
      virtualNumber: '+15551234567',
      senderMappingVerified: true,
      inboundWebhookUrl: 'http://example.invalid/api/outreach/sms/webhook',
      statusCallbackUrl: 'https://example.invalid/api/outreach/sms/status'
    });
    expect(missingCallback).toMatchObject({
      configured: true,
      senderVerified: true,
      callbacksConfigured: false,
      liveDispatchSupported: false,
      status: 'https_webhooks_required'
    });

    const ready = evaluateTwilioReadiness({
      provider: 'twilio',
      accountSid: TWILIO_ACCOUNT_SID,
      authToken: 'unit-test-token',
      virtualNumber: '+15551234567',
      senderMappingVerified: true,
      inboundWebhookUrl: 'https://example.invalid/api/outreach/sms/webhook',
      statusCallbackUrl: 'https://example.invalid/api/outreach/sms/status'
    });
    expect(ready).toMatchObject({
      configured: true,
      senderVerified: true,
      callbacksConfigured: true,
      liveDispatchSupported: true,
      status: 'configured_unverified'
    });
  });

  it('does not mark WhatsApp inbound ready before a workspace number mapping and signed-webhook secrets exist', () => {
    const credentialsOnly = evaluateWhatsAppReadiness({
      accessToken: 'unit-test-meta-token',
      phoneNumberId: '123456789012345',
      phoneNumberMapped: false,
      appSecret: 'unit-test-app-secret',
      verifyToken: 'unit-test-verify-token'
    });
    expect(credentialsOnly).toMatchObject({
      configured: true,
      phoneNumberMapped: false,
      webhookConfigured: true,
      liveInboundSupported: false,
      liveOutboundSupported: false,
      status: 'phone_number_mapping_required'
    });

    const mappedWithoutWebhook = evaluateWhatsAppReadiness({
      accessToken: 'unit-test-meta-token',
      phoneNumberId: '123456789012345',
      phoneNumberMapped: true,
      appSecret: '',
      verifyToken: 'unit-test-verify-token'
    });
    expect(mappedWithoutWebhook.status).toBe('webhook_secret_required');
  });

  it('marks mapped and signed WhatsApp inbound as configured but unverified', () => {
    const result = evaluateWhatsAppReadiness({
      accessToken: 'unit-test-meta-token',
      phoneNumberId: '123456789012345',
      phoneNumberMapped: true,
      appSecret: 'unit-test-app-secret',
      verifyToken: 'unit-test-verify-token'
    });
    expect(result).toMatchObject({
      configured: true,
      phoneNumberMapped: true,
      webhookConfigured: true,
      liveInboundSupported: true,
      liveOutboundSupported: false,
      status: 'configured_unverified'
    });
  });
});
