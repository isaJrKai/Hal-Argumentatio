const RETRY_DELAYS_MS = [350, 700];
function storedValue(key: string): string | null {
  try { return typeof window === 'undefined' ? null : window.localStorage.getItem(key); } catch { return null; }
}
function requestUrl(input: RequestInfo | URL): URL | null {
  if (typeof window === 'undefined') return null;
  const raw = input instanceof Request ? input.url : input instanceof URL ? input.toString() : input;
  try { return new URL(raw, window.location.origin); } catch { return null; }
}
function firstPartyApi(url: URL | null): boolean {
  return Boolean(url && typeof window !== 'undefined' && url.origin === window.location.origin && /^\/api(?:\/|$)/.test(url.pathname));
}
function reviewMode(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('review') === '1';
}
/** Explicit authenticated API client. Non-API and third-party fetches pass through unchanged. */
export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = requestUrl(input);
  if (!firstPartyApi(url)) return fetch(input, init);
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init.headers).forEach((v, k) => headers.set(k, v));
  const preview = reviewMode();
  const token = preview ? null : storedValue('halbiz_auth_token') || storedValue('token');
  const auth = headers.get('Authorization') || '';
  if (token && (!auth.trim() || /^Bearer\s*(?:null|undefined)?$/i.test(auth.trim()))) headers.set('Authorization', `Bearer ${token}`);
  headers.set('x-active-ai', storedValue('hal_active_ai') || 'gemini');
  const requestInit: RequestInit = { ...init, headers };
  const method = (requestInit.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
  let response: Response | undefined;
  for (let attempt = 0; attempt <= (method === 'GET' && !preview ? RETRY_DELAYS_MS.length : 0); attempt += 1) {
    try { response = await fetch(input, requestInit); break; }
    catch (error) {
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay === undefined || requestInit.signal?.aborted) throw error;
      await new Promise<void>(resolve => window.setTimeout(resolve, delay));
    }
  }
  if (!response) throw new Error('The API request failed.');
  if (response.status === 401 && !url?.pathname.startsWith('/api/auth/') && !preview && token) {
    window.dispatchEvent(new Event('halbiz_auth_expired'));
  }
  return response;
}
