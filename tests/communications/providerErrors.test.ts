import { describe, expect, it } from 'vitest';
import { classifyProviderError } from '../../src/services/communications/providerErrors';

describe('communications provider failure classification', () => {
  it('treats validation and authorization failures as permanent', () => {
    expect(classifyProviderError(new Error('Provider rejected HTTP 422')).failureClass).toBe('permanent');
    expect(classifyProviderError(new Error('Provider rejected HTTP 401')).failureClass).toBe('permanent');
  });
  it('retries only explicitly temporary provider responses', () => {
    expect(classifyProviderError(new Error('Provider rejected HTTP 429')).failureClass).toBe('temporary');
    expect(classifyProviderError(new Error('Provider rejected HTTP 503')).failureClass).toBe('temporary');
  });
  it('does not automatically retry an ambiguous network outcome', () => {
    expect(classifyProviderError(new Error('Connection closed after request submission')).failureClass).toBe('uncertain');
  });
});
