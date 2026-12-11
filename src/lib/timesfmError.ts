/**
 * Classify missing or inadequate tenant-owned Google Ads observations as a
 * data-readiness state. These conditions must never be reported as model outages.
 */
export function isInsufficientTimesFmHistory(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const normalized = message.toLowerCase();
  return [
    'no tenant-scoped google ads history',
    'insufficient google ads history',
    'at least 8 observed weekly conversion totals',
    'historical conversion totals contain no positive observations'
  ].some((reason) => normalized.includes(reason));
}
