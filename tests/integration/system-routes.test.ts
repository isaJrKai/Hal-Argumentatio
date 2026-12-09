import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app/createApp';
import { registerSystemRoutes } from '../../src/app/routes/systemRoutes';

function register(app: ReturnType<typeof createApp>, dependencies?: Partial<Parameters<typeof registerSystemRoutes>[1]>) {
  const authenticate = (_req: any, _res: any, next: () => void) => next();
  const query = vi.fn().mockResolvedValue({
    rows: [{ version: 'PostgreSQL 16.4 on x86_64', current_database: 'hal_test', current_user: 'postgres' }],
  });
  const release = vi.fn();
  const connect = vi.fn().mockResolvedValue({ query, release });
  registerSystemRoutes(app, {
    authenticate,
    getPostgresPool: () => ({ connect }),
    encrypt: (value) => `encrypted:${value}`,
    decrypt: (value) => value.startsWith('encrypted:') ? value.slice('encrypted:'.length) : '',
    ...dependencies,
  });
  return { connect, query, release };
}

describe('extracted system diagnostics routes', () => {
  it('reports database provider and version through the application pool', async () => {
    const app = createApp();
    const { connect, release } = register(app);
    const response = await request(app).get('/api/system/postgres-status').expect(200);
    expect(response.body).toMatchObject({
      connected: true,
      provider: 'PostgreSQL',
      version: 'PostgreSQL 16.4',
    });
    expect(connect).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('does not disclose raw database connection errors', async () => {
    const app = createApp();
    register(app, {
      getPostgresPool: () => ({
        connect: async () => {
          throw new Error('postgres://user:secret@internal.database');
        },
      }),
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const response = await request(app).get('/api/system/postgres-status').expect(200);
      expect(response.body.connected).toBe(false);
      expect(response.body.message).not.toContain('secret');
      expect(JSON.stringify(log.mock.calls)).not.toContain('secret');
    } finally {
      log.mockRestore();
    }
  });

  it('verifies encryption with a generated probe and never returns probe contents', async () => {
    const app = createApp();
    register(app);
    const response = await request(app).get('/api/system/diagnostics/crypto').expect(200);
    expect(response.body).toEqual({
      status: 'verified',
      algorithm: 'AES-256-GCM',
      roundTrip: true,
    });
    expect(JSON.stringify(response.body)).not.toContain('hal-crypto-probe');
  });

  it('fails the crypto probe when the decrypt result does not match', async () => {
    const app = createApp();
    register(app, { decrypt: () => 'not-the-plaintext' });
    const response = await request(app).get('/api/system/diagnostics/crypto').expect(503);
    expect(response.body.status).toBe('failed');
  });

  it('keeps diagnostics behind the injected authentication middleware', async () => {
    const app = createApp();
    const denied = (_req: any, res: any) => res.status(401).json({ error: 'unauthorized' });
    register(app, { authenticate: denied });
    await request(app).get('/api/system/diagnostics/crypto').expect(401);
  });
});
