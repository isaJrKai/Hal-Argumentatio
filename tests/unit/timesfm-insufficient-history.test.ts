import { describe, expect, it } from 'vitest';
import { isInsufficientTimesFmHistory } from '../../src/lib/timesfmError';

describe('TimesFM forecast readiness classification', () => {
  it.each([
    'Forecast unavailable: no tenant-scoped Google Ads history was found.',
    'Forecast unavailable: at least 8 observed weekly conversion totals are required by TimesFM.',
    'Forecast unavailable: historical conversion totals contain no positive observations.',
    'Insufficient Google Ads history for an eligible forecast.'
  ])('recognizes missing or ineligible history: %s', (message) => {
    expect(isInsufficientTimesFmHistory(new Error(message))).toBe(true);
  });

  it.each([
    'TimesFM model weights failed to load.',
    'Forecast unavailable: configure a valid target CAC before running budget guardrails.',
    'Database connection timed out.'
  ])('does not hide operational or unrelated failures: %s', (message) => {
    expect(isInsufficientTimesFmHistory(new Error(message))).toBe(false);
  });

  it('handles absent and non-error values safely', () => {
    expect(isInsufficientTimesFmHistory(null)).toBe(false);
    expect(isInsufficientTimesFmHistory(undefined)).toBe(false);
  });
});
