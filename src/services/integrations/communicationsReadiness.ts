export type CommunicationIntegrationStatus =
  | 'not_configured'
  | 'phone_number_mapping_required'
  | 'sender_verification_required'
  | 'webhook_secret_required'
  | 'https_webhooks_required'
  | 'configured_unverified';

export interface TwilioReadinessInput {
  provider: string;
  accountSid?: string | null;
  authToken?: string | null;
  virtualNumber?: string | null;
  senderMappingVerified: boolean;
  inboundWebhookUrl?: string | null;
  statusCallbackUrl?: string | null;
}

export interface WhatsAppReadinessInput {
  accessToken?: string | null;
  phoneNumberId?: string | null;
  phoneNumberMapped: boolean;
  appSecret?: string | null;
  verifyToken?: string | null;
}

/**
 * The SMS path is live-capable only when the exact workspace sender mapping
 * and both HTTPS webhook endpoints are present, in addition to Twilio auth.
 * Consent and lead eligibility are checked separately for every message.
 */
export function evaluateTwilioReadiness(input: TwilioReadinessInput) {
  const credentialsConfigured = Boolean(
    input.provider === 'twilio' &&
    input.accountSid &&
    /^AC[0-9a-f]{32}$/i.test(input.accountSid) &&
    input.authToken &&
    input.virtualNumber &&
    /^\\+[1-9]\\d{7,14}$/.test(input.virtualNumber)
  );
  const senderVerified = Boolean(credentialsConfigured && input.senderMappingVerified);
  const callbacksConfigured = Boolean(
    input.inboundWebhookUrl?.startsWith('https://') &&
    input.statusCallbackUrl?.startsWith('https://')
  );
  const liveDispatchSupported = credentialsConfigured && senderVerified && callbacksConfigured;
  const status: CommunicationIntegrationStatus = liveDispatchSupported
    ? 'configured_unverified'
    : !credentialsConfigured
      ? 'not_configured'
      : !senderVerified
        ? 'sender_verification_required'
        : 'https_webhooks_required';

  return {
    configured: credentialsConfigured,
    senderVerified,
    callbacksConfigured,
    liveDispatchSupported,
    status
  };
}

/**
 * WhatsApp inbound is enabled only after the tenant's phone-number ID is
 * verified and mapped, and the signed webhook secrets are configured.
 * Outbound WhatsApp remains a separate, currently unsupported capability.
 */
export function evaluateWhatsAppReadiness(input: WhatsAppReadinessInput) {
  const credentialsConfigured = Boolean(input.accessToken && input.phoneNumberId);
  const phoneNumberMapped = Boolean(credentialsConfigured && input.phoneNumberMapped);
  const webhookConfigured = Boolean(input.appSecret && input.verifyToken);
  const liveInboundSupported = credentialsConfigured && phoneNumberMapped && webhookConfigured;
  const status: CommunicationIntegrationStatus = liveInboundSupported
    ? 'configured_unverified'
    : !credentialsConfigured
      ? 'not_configured'
      : !phoneNumberMapped
        ? 'phone_number_mapping_required'
        : 'webhook_secret_required';

  return {
    configured: credentialsConfigured,
    phoneNumberMapped,
    webhookConfigured,
    liveInboundSupported,
    liveOutboundSupported: false as const,
    status
  };
}
