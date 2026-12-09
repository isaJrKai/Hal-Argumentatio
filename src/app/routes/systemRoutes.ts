import { randomBytes } from 'node:crypto';
import type { Express, RequestHandler } from 'express';

interface SystemDatabaseClient {
  query: (sql: string) => Promise<{ rows: Array<Record<string, unknown>> }>;
  release: () => void;
}

export interface SystemRouteDependencies {
  authenticate: RequestHandler;
  getPostgresPool: () => { connect: () => Promise<SystemDatabaseClient> };
  encrypt: (value: string) => string;
  decrypt: (value: string) => string;
}

export function registerSystemRoutes(app: Express, dependencies: SystemRouteDependencies): void {
  app.get('/api/system/postgres-status', dependencies.authenticate, async (_req, res) => {
    let client: SystemDatabaseClient | undefined;
    try {
      client = await dependencies.getPostgresPool().connect();
      const result = await client.query('SELECT version(), current_database(), current_user;');
      const version = String(result.rows[0]?.version || 'PostgreSQL');
      return res.json({
        connected: true,
        message: 'Connected to the application PostgreSQL database.',
        version: version.split(' on ')[0],
        provider: version.toLowerCase().includes('neon') ? 'Neon PostgreSQL' : 'PostgreSQL',
      });
    } catch (error) {
      console.error('[HAL system status] PostgreSQL check failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      // Preserve the existing response shape while keeping connection details private.
      return res.json({ connected: false, message: 'The application database could not be verified.' });
    } finally {
      client?.release();
    }
  });

  app.get('/api/system/diagnostics/crypto', dependencies.authenticate, (_req, res) => {
    try {
      const probe = `hal-crypto-probe:${randomBytes(32).toString('hex')}`;
      const ciphertext = dependencies.encrypt(probe);
      const verified = Boolean(
        ciphertext && ciphertext !== probe && dependencies.decrypt(ciphertext) === probe
      );
      if (!verified) {
        return res.status(503).json({
          status: 'failed',
          algorithm: 'AES-256-GCM',
          error: 'Encryption round-trip verification failed.',
        });
      }
      return res.json({ status: 'verified', algorithm: 'AES-256-GCM', roundTrip: true });
    } catch (error) {
      console.error('[HAL crypto diagnostics] Self-test failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      return res.status(503).json({
        status: 'failed',
        error: 'Encryption self-test failed.',
      });
    }
  });
}
