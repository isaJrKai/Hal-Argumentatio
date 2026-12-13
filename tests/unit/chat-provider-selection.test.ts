import { describe, expect, it } from 'vitest';
import { resolveChatProvider } from '../../src/lib/chatProviderSelection';

const available = {
  enableGrounding: false,
  geminiConfigured: true,
  nemotronConfigured: true,
  anthropicConfigured: true,
  openaiConfigured: true,
};

describe('chat provider selection', () => {
  it('prefers Gemini for an unpinned chat when available', () => {
    expect(resolveChatProvider(available)).toBe('gemini');
  });

  it('uses a tenant OpenAI key when OpenAI is explicitly requested', () => {
    expect(resolveChatProvider({ ...available, requestedProvider: 'openai' })).toBe('openai');
  });

  it('falls back to OpenAI when all other providers are unavailable', () => {
    expect(resolveChatProvider({
      ...available,
      geminiConfigured: false,
      nemotronConfigured: false,
      anthropicConfigured: false,
    })).toBe('openai');
  });

  it('uses a tenant Anthropic key when Anthropic is explicitly requested', () => {
    expect(resolveChatProvider({ ...available, requestedProvider: 'anthropic' })).toBe('anthropic');
  });

  it('uses Anthropic when the requested Gemini provider is unavailable', () => {
    expect(resolveChatProvider({
      ...available,
      requestedProvider: 'gemini',
      geminiConfigured: false,
    })).toBe('anthropic');
  });

  it('uses Nemotron when Gemini is unavailable and Anthropic is not configured', () => {
    expect(resolveChatProvider({
      ...available,
      geminiConfigured: false,
      anthropicConfigured: false,
    })).toBe('nemotron');
  });

  it('falls back to Gemini when Nemotron and Anthropic are unavailable', () => {
    expect(resolveChatProvider({
      ...available,
      requestedProvider: 'nemotron',
      nemotronConfigured: false,
      anthropicConfigured: false,
    })).toBe('gemini');
  });

  it('selects dual only when both deployment providers are available', () => {
    expect(resolveChatProvider({ ...available, requestedProvider: 'dual' })).toBe('dual');
    expect(resolveChatProvider({
      ...available,
      requestedProvider: 'dual',
      nemotronConfigured: false,
    })).toBe('gemini');
  });

  it('forces Gemini for grounded search even when Anthropic is preferred', () => {
    expect(resolveChatProvider({
      ...available,
      requestedProvider: 'anthropic',
      enableGrounding: true,
    })).toBe('gemini');
  });

  it('refuses to claim search grounding without Gemini', () => {
    expect(() => resolveChatProvider({
      ...available,
      geminiConfigured: false,
      enableGrounding: true,
    })).toThrow(/grounding requires a configured Gemini API key/i);
  });

  it('returns an actionable configuration error when no provider is configured', () => {
    expect(() => resolveChatProvider({
      enableGrounding: false,
      geminiConfigured: false,
      nemotronConfigured: false,
      anthropicConfigured: false,
      openaiConfigured: false,
    })).toThrow(/Add a Gemini, NVIDIA Nemotron, Anthropic, or OpenAI key in Settings/i);
  });
});
