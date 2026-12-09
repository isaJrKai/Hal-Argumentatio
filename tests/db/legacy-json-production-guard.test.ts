import { describe, expect, it } from 'vitest';
import { assertLegacyJsonModeAllowed } from '../../src/db/legacyJsonStore';

describe('legacy JSON production-mode guard', () => {
  it('rejects an explicitly enabled JSON runtime in production', () => {
    expect(() => assertLegacyJsonModeAllowed({
      APP_ENV: 'production',
      LEGACY_JSON_MODE: 'true',
    })).toThrow(/Legacy JSON mode is forbidden in production/);
  });

  it('allows local demo mode when explicitly enabled outside production', () => {
    expect(() => assertLegacyJsonModeAllowed({
      APP_ENV: 'development',
      LEGACY_JSON_MODE: 'true',
    })).not.toThrow();
  });

  it('does not treat an unset or false legacy flag as a mode request', () => {
    expect(() => assertLegacyJsonModeAllowed({ APP_ENV: 'production' })).not.toThrow();
    expect(() => assertLegacyJsonModeAllowed({
      APP_ENV: 'production',
      LEGACY_JSON_MODE: 'false',
    })).not.toThrow();
  });
});
