import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.tsx', 'utf8');
const entry = readFileSync('src/main.tsx', 'utf8');
const client = readFileSync('src/lib/apiClient.ts', 'utf8');

describe('explicit first-party API client', () => {
  it('does not replace the browser fetch implementation globally', () => {
    expect(app).not.toContain('window.fetch =');
    expect(entry).not.toContain('window.fetch =');
    expect(app).not.toContain('Global fetch interceptor');
  });
  it('centralises auth and active model headers for first-party API calls', () => {
    expect(client).toContain('Authorization');
    expect(client).toContain('x-active-ai');
    expect(client).toContain("localStorage.getItem('hal_active_ai')");
    expect(client).toContain('halbiz_auth_expired');
    expect(client).toContain('API_RETRY_DELAYS_MS');
  });
  it('keeps external provider requests on the normal fetch path', () => {
    expect(client).toContain('if (!firstPartyApi(url)) return fetch(input, init)');
    expect(client).toContain('url.origin === window.location.origin');
  });
});
