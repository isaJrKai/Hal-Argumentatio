import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app/createApp';
import { resolveAllowedOrigins } from '../../src/app/cors';

describe('explicit CORS origin policy', () => {
  it('normalizes exact HTTPS origins and local development origins only', () => {
    const origins = resolveAllowedOrigins(
      'https://hal.example, https://hal.example/path, http://localhost:3000, http://127.0.0.1:5173, http://public.example'
    );
    expect([...origins]).toEqual([
      'https://hal.example',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
    ]);
  });

  it('allows configured browser origins and exposes only the request ID header', async () => {
    const app = createApp({ allowedOrigins: resolveAllowedOrigins('https://hal.example') });
    app.get('/_test/cors', (_req, res) => res.json({ ok: true }));
    const response = await request(app)
      .get('/_test/cors')
      .set('origin', 'https://hal.example')
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBe('https://hal.example');
    expect(response.headers['access-control-expose-headers']).toBe('X-Request-Id');
    expect(response.headers.vary).toContain('Origin');
  });

  it('rejects preflight requests from unconfigured origins', async () => {
    const app = createApp({ allowedOrigins: resolveAllowedOrigins('https://hal.example') });
    app.options('/_test/cors', (_req, res) => res.sendStatus(204));
    await request(app)
      .options('/_test/cors')
      .set('origin', 'https://attacker.example')
      .expect(403);
  });

  it('does not emit allow-origin for unconfigured simple requests', async () => {
    const app = createApp({ allowedOrigins: resolveAllowedOrigins('https://hal.example') });
    app.get('/_test/cors', (_req, res) => res.json({ ok: true }));
    const response = await request(app)
      .get('/_test/cors')
      .set('origin', 'https://attacker.example')
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
