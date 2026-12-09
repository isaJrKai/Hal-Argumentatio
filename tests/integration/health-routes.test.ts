import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app/createApp';
import { registerHealthRoutes, type ApplicationDatabaseState } from '../../src/app/routes/healthRoutes';

const requiredTableNames = [
  'contractors', 'leads', 'chat_projects', 'chat_conversations', 'chat_messages',
  'lead_events', 'revenue_outcomes', 'client_projects', 'proposals',
  'proposal_signing_links', 'invoices', 'invoice_payments', 'revenue_records',
  'campaigns', 'work_tasks', 'work_events', 'hermes_lab_artifacts',
  'communications_outbox', 'communications_delivery_events', 'forecasts',
  'prediction_outcomes', 'learning_insights', 'outreach_sequences',
  'revoked_tokens', 'password_reset_tokens', 'hal_loops',
];

function makeHealthApp(state: ApplicationDatabaseState, rows: Array<Record<string, unknown>> = []) {
  const client = {
    query: vi.fn().mockResolvedValue({ rows }),
    release: vi.fn(),
  };
  const pool = { connect: vi.fn().mockResolvedValue(client) };
  const app = createApp();
  registerHealthRoutes(app, {
    getDatabaseState: () => state,
    getPostgresPool: () => pool,
    now: () => new Date('2026-12-09T12:00:00.000Z'),
    uptimeSeconds: () => 42,
  });
  return { app, pool, client };
}

describe('liveness and readiness routes', () => {
  it('keeps liveness independent of database readiness', async () => {
    const { app, pool } = makeHealthApp('starting');
    const response = await request(app).get('/api/health').expect(200);
    expect(response.body).toEqual({
      status: 'ok',
      uptimeSeconds: 42,
      timestamp: '2026-12-09T12:00:00.000Z',
    });
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it('does not attempt a database query while bootstrap is incomplete', async () => {
    const { app, pool } = makeHealthApp('starting');
    const response = await request(app).get('/api/ready').expect(503);
    expect(response.body.ready).toBe(false);
    expect(response.body.status).toBe('starting');
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it('reports database readiness only when every required table exists', async () => {
    const allTablesPresent = Object.fromEntries(requiredTableNames.map((table) => [table, true]));
    const { app, pool, client } = makeHealthApp('ready', [allTablesPresent]);
    const response = await request(app).get('/api/ready').expect(200);
    expect(response.body.status).toBe('ready');
    expect(response.body.database).toBe('connected');
    expect(response.body.checkedTables).toEqual(requiredTableNames);
    expect(pool.connect).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('keeps readiness false without disclosing schema names or connection details', async () => {
    const { app, client } = makeHealthApp('ready', [{ contractors: true, leads: false }]);
    const response = await request(app).get('/api/ready').expect(503);
    expect(response.body.status).toBe('not_ready');
    expect(response.body.missingTableCount).toBeGreaterThan(0);
    expect(JSON.stringify(response.body)).not.toContain('leads');
    expect(response.body).not.toHaveProperty('connectionString');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('fails readiness closed when PostgreSQL cannot be checked', async () => {
    const client = {
      query: vi.fn().mockRejectedValue(new Error('postgres://private-credential@db.example')),
      release: vi.fn(),
    };
    const app = createApp();
    registerHealthRoutes(app, {
      getDatabaseState: () => 'ready',
      getPostgresPool: () => ({ connect: async () => client }),
    });
    const response = await request(app).get('/api/ready').expect(503);
    expect(response.body.status).toBe('not_ready');
    expect(JSON.stringify(response.body)).not.toContain('private-credential');
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});
