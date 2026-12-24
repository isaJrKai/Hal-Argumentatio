/** True when a tenant lacks genuine, eligible Google Ads history for forecasting. */
export function isInsufficientTimesFmHistory(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const normalized = message.toLowerCase();
  return normalized.includes('no tenant-scoped google ads history')
    || normalized.includes('insufficient google ads history')
    || normalized.includes('at least 8 observed weekly conversion totals')
    || normalized.includes('historical conversion totals contain no positive observations');
}
