export type ProviderFailureClass = 'temporary' | 'permanent' | 'configuration' | 'uncertain';

export interface ClassifiedProviderError {
  failureClass: ProviderFailureClass;
  code: string;
  safeMessage: string;
}

const PERMANENT_HTTP = new Set([400, 401, 403, 404, 410, 422]);
const TEMPORARY_HTTP = new Set([408, 409, 425, 429]);

export function safeProviderMessage(value: string): string {
  return value
    .replace(/\+[1-9]\d{7,14}/g, '[phone]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, 'Bearer [redacted]')
    .slice(0, 500);
}

export function classifyProviderError(error: unknown): ClassifiedProviderError {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const message = error instanceof Error ? error.message : String(error || 'Provider request failed');
  const http = message.match(/HTTP\s+(\d{3})/i);

  if (
    name.includes('ConfigurationError') ||
    name.includes('HashConfigurationError') ||
    /api key|auth token|sender.*required|from.*required|not configured|configuration/i.test(message)
  ) {
    return {
      failureClass: 'configuration',
      code: name || 'PROVIDER_CONFIGURATION',
      safeMessage: safeProviderMessage(message),
    };
  }

  if (http) {
    const status = Number(http[1]);
    if (PERMANENT_HTTP.has(status)) {
      return {
        failureClass: 'permanent',
        code: 'HTTP_' + status,
        safeMessage: safeProviderMessage(message),
      };
    }
    if (TEMPORARY_HTTP.has(status) || status >= 500) {
      return {
        failureClass: 'temporary',
        code: 'HTTP_' + status,
        safeMessage: safeProviderMessage(message),
      };
    }
  }

  if (/invalid recipient|malformed recipient|unsubscribed|suppressed|not verified|template violation/i.test(message)) {
    return {
      failureClass: 'permanent',
      code: 'PROVIDER_VALIDATION',
      safeMessage: safeProviderMessage(message),
    };
  }

  // Without a definitive provider rejection, do not automatically retry:
  // the provider may have accepted the request before the connection failed.
  return {
    failureClass: 'uncertain',
    code: name || 'PROVIDER_OUTCOME_UNKNOWN',
    safeMessage: safeProviderMessage(message),
  };
}
