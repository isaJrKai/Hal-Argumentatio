export type ChatProvider = 'anthropic' | 'gemini' | 'nemotron' | 'openai' | 'dual';

export interface ChatProviderAvailability {
  requestedProvider?: string;
  enableGrounding: boolean;
  geminiConfigured: boolean;
  nemotronConfigured: boolean;
  anthropicConfigured: boolean;
  openaiConfigured: boolean;
}

/**
 * Resolve a chat provider from server-verified credential availability.
 * Grounded search is deliberately restricted to Gemini.
 */
export function resolveChatProvider(availability: ChatProviderAvailability): ChatProvider {
  const {
    requestedProvider,
    enableGrounding,
    geminiConfigured,
    nemotronConfigured,
    anthropicConfigured,
    openaiConfigured,
  } = availability;
  const requested = requestedProvider?.trim().toLowerCase();

  if (enableGrounding) {
    if (geminiConfigured) return 'gemini';
    throw new Error('Search grounding requires a configured Gemini API key. Configure Gemini in Settings or turn off Search and retry.');
  }

  if (requested === 'anthropic' && anthropicConfigured) return 'anthropic';
  if (requested === 'gemini' && geminiConfigured) return 'gemini';
  if (requested === 'nemotron' && nemotronConfigured) return 'nemotron';
  if (requested === 'openai' && openaiConfigured) return 'openai';
  if (requested === 'dual' && geminiConfigured && nemotronConfigured) return 'dual';

  if (requested === 'dual') {
    if (geminiConfigured) return 'gemini';
    if (nemotronConfigured) return 'nemotron';
  }

  // Provider-specific fallback order preserves the product's normal routing:
  // Gemini -> Nemotron -> Anthropic -> OpenAI, except when a requested
  // provider has its own explicit, tested fallback preference.
  if (requested === 'gemini' && !geminiConfigured) {
    if (anthropicConfigured) return 'anthropic';
    if (nemotronConfigured) return 'nemotron';
    if (openaiConfigured) return 'openai';
  }
  if (requested === 'nemotron' && !nemotronConfigured) {
    if (geminiConfigured) return 'gemini';
    if (anthropicConfigured) return 'anthropic';
    if (openaiConfigured) return 'openai';
  }
  if (requested === 'anthropic' && !anthropicConfigured) {
    if (geminiConfigured) return 'gemini';
    if (nemotronConfigured) return 'nemotron';
    if (openaiConfigured) return 'openai';
  }
  if (requested === 'openai' && !openaiConfigured) {
    if (geminiConfigured) return 'gemini';
    if (nemotronConfigured) return 'nemotron';
    if (anthropicConfigured) return 'anthropic';
  }

  if (!requested) {
    if (geminiConfigured) return 'gemini';
    if (nemotronConfigured) return 'nemotron';
    if (anthropicConfigured) return 'anthropic';
    if (openaiConfigured) return 'openai';
  }

  if (geminiConfigured) return 'gemini';
  if (nemotronConfigured) return 'nemotron';
  if (anthropicConfigured) return 'anthropic';
  if (openaiConfigured) return 'openai';

  throw new Error('No AI provider is configured. Add a Gemini, NVIDIA Nemotron, Anthropic, or OpenAI key in Settings before starting a chat.');
}
