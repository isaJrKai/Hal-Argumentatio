export function parseLegacyDatabase(raw: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Legacy database content must be a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

export interface LegacyJsonEnvironment {
  APP_ENV?: string;
  LEGACY_JSON_MODE?: string;
}

/**
 * Prevents an explicitly requested legacy JSON runtime mode in production.
 * This is an early cutover guard, not proof that all legacy JSON consumers have
 * been removed. The production JSON system-of-record cutover remains Phase 2.
 */
export function assertLegacyJsonModeAllowed(
  environment: LegacyJsonEnvironment = process.env
): void {
  if (
    environment.APP_ENV === 'production' &&
    environment.LEGACY_JSON_MODE === 'true'
  ) {
    throw new Error(
      'Legacy JSON mode is forbidden in production. Configure PostgreSQL and use the controlled migration/import path.'
    );
  }
}
