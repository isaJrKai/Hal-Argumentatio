import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isInsufficientTimesFmHistory } from '../../src/lib/timesfmError';

describe('TimesFM forecast readiness classification', () => {
  it.each([
    'Forecast unavailable: no tenant-scoped Google Ads history was found.',
    'Insufficient Google Ads history for an eligible forecast.',
    'Forecast unavailable: at least 8 observed weekly conversion totals are required by TimesFM.',
    'Forecast unavailable: historical conversion totals contain no positive observations.'
  ])('recognizes data-readiness state: %s', (message) => {
    expect(isInsufficientTimesFmHistory(new Error(message))).toBe(true);
  });

  it.each([
    'TimesFM model weights failed to load.',
    'Forecast unavailable: configure a valid target CAC before running budget guardrails.',
    'Forecast unavailable: configure the private TimesFM service or wait for a fresh scheduled TimesFM batch forecast for this territory.',
    'Database connection timed out.'
  ])('does not classify operational or unrelated failures as missing history: %s', (message) => {
    expect(isInsufficientTimesFmHistory(new Error(message))).toBe(false);
  });

  it('does not classify absent or non-string errors as missing history', () => {
    expect(isInsufficientTimesFmHistory(null)).toBe(false);
    expect(isInsufficientTimesFmHistory(undefined)).toBe(false);
    expect(isInsufficientTimesFmHistory({ message: 'no tenant-scoped Google Ads history' })).toBe(false);
  });
});

describe('TimesFM API readiness response contract', () => {
  it('returns a stable readiness code and actionable import guidance without an error log', () => {
    const source = readFileSync('server.ts', 'utf8');
    const start = source.indexOf("app.post(['/api/ai/test-timesfm', '/api/forecast/scenario']");
    const end = source.indexOf('// ─── GEOCODING SERVICE API', start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const route = source.slice(start, end);

    expect(route).toContain('isInsufficientTimesFmHistory(err)');
    expect(route).toContain("code: 'INSUFFICIENT_HISTORY'");
    expect(route).toContain('Import verified Google Ads history covering at least eight complete weeks');
    expect(route).toContain('tenant history is not yet sufficient.');
    expect(route).toContain('TimesFM inference is currently unavailable. No substitute forecast was generated.');
  });
});
