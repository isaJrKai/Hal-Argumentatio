export type CommunicationChannel = 'email' | 'sms' | 'whatsapp';
export type CommunicationProvider = 'resend' | 'twilio';

export interface ProviderChannel {
  provider: CommunicationProvider;
  channel: CommunicationChannel;
}

/**
 * Only pairs with a real, implemented outbound adapter are claimable.
 * WhatsApp inbound is implemented elsewhere; outbound is deliberately not
 * advertised as supported until a real Meta/Twilio WhatsApp sender exists.
 */
export const SUPPORTED_PROVIDER_CHANNELS: readonly ProviderChannel[] = [
  { provider: 'resend', channel: 'email' },
  { provider: 'twilio', channel: 'sms' },
] as const;

export function isSupportedProviderChannel(provider: string, channel: string): boolean {
  return SUPPORTED_PROVIDER_CHANNELS.some(
    (entry) => entry.provider === provider && entry.channel === channel
  );
}
