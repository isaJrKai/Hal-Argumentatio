import type { Express } from 'express';

export type ApplicationDatabaseState = 'starting' | 'ready' | 'failed';

export interface HealthDatabaseClient {
  query: (sql: string) => Promise<{ rows: Array<Record<string, unknown>> }>;
  release: () => void;
}

export interface HealthDatabasePool {
  connect: () => Promise<HealthDatabaseClient>;
}

export interface HealthRouteDependencies {
  getDatabaseState: () => ApplicationDatabaseState;
  getPostgresPool: () => HealthDatabasePool;
  now?: () => Date;
  uptimeSeconds?: () => number;
}

const REQUIRED_READY_TABLES = [
  'contractors',
  'leads',
  'chat_projects',
  'chat_conversations',
  'chat_messages',
  'lead_events',
  'revenue_outcomes',
  'client_projects',
  'proposals',
  'proposal_signing_links',
  'invoices',
  'invoice_payments',
  'revenue_records',
  'campaigns',
  'work_tasks',
  'work_events',
  'hermes_lab_artifacts',
  'communications_outbox',
  'communications_delivery_events',
  'forecasts',
  'prediction_outcomes',
  'learning_insights',
  'outreach_sequences',
  'revoked_tokens',
  'password_reset_tokens',
  'hal_loops',
] as const;

const REQUIRED_TABLE_QUERY = `SELECT
  ${REQUIRED_READY_TABLES
    .map((table) => `to_regclass('public.${table}') IS NOT NULL AS "${table}"`)
    .join(',\n  ')}`;

export function registerHealthRoutes(app: Express, dependencies: HealthRouteDependencies): void {
  const now = dependencies.now || (() => new Date());
  const uptimeSeconds = dependencies.uptimeSeconds || (() => Math.floor(process.uptime()));

  // Liveness intentionally does not query the database.
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      uptimeSeconds: uptimeSeconds(),
      timestamp: now().toISOString(),
    });
  });

  // Readiness depends on bootstrap state and the same pool used by application routes.
  app.get('/api/ready', async (_req, res) => {
    const databaseState = dependencies.getDatabaseState();
    if (databaseState !== 'ready') {
      return res.status(503).json({
        ready: false,
        status: databaseState,
        error: databaseState === 'failed'
          ? 'Application database initialization failed.'
          : 'Application database initialization is still in progress.',
      });
    }

    let client: HealthDatabaseClient | undefined;
    try {
      const pool = dependencies.getPostgresPool();
      client = await pool.connect();
      const result = await client.query(REQUIRED_TABLE_QUERY);
      const checks = result.rows[0] || {};
      const missingTables = REQUIRED_READY_TABLES.filter((table) => checks[table] !== true);

      if (missingTables.length > 0) {
        console.error('[HAL readiness] Required database schema is incomplete.', {
          missingTableCount: missingTables.length,
        });
        return res.status(503).json({
          status: 'not_ready',
          database: 'connected',
          error: 'Required application database schema is incomplete.',
          missingTableCount: missingTables.length,
          timestamp: now().toISOString(),
        });
      }

      return res.json({
        status: 'ready',
        database: 'connected',
        checkedTables: REQUIRED_READY_TABLES,
        timestamp: now().toISOString(),
      });
    } catch (error) {
      console.error('[HAL readiness] Database check failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      return res.status(503).json({
        status: 'not_ready',
        database: 'unavailable',
        error: 'The application database is not ready.',
        timestamp: now().toISOString(),
      });
    } finally {
      client?.release();
    }
  });
}
