import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app/createApp';
import {
  createDefaultPublicLinkConfig,
  createPublicLinkMiddleware,
  registerPublicLinkRoutes,
} from '../../src/app/publicLinkAccess';

function setup(options: {
  mode?: 'safe_sandbox' | 'disabled' | 'open';
  rateLimitPerMinute?: number;
  aiLimitPerTenMin?: number;
  now?: () => number;
} = {}) {
  const config = createDefaultPublicLinkConfig();
  config.mode = options.mode || 'safe_sandbox';
  config.rateLimitPerMinute = options.rateLimitPerMinute ?? 60;
  config.aiLimitPerTenMin = options.aiLimitPerTenMin ?? 5;
  const app = createApp();
  app.use(createPublicLinkMiddleware(config, {
    publicDemoHost: 'community.hal.test',
    now: options.now,
  }));
  app.get('/api/_test/public', (req, res) => {
    res.json({ publicVisitor: Boolean((req as any).isPublicVisitor) });
  });
  app.post('/api/ai/generate', (_req, res) => res.json({ accepted: true }));
  app.delete('/api/contractors/test', (_req, res) => res.json({ deleted: true }));
  registerPublicLinkRoutes(app, config, {
    authenticate: (_req, _res, next) => next(),
    requireRole: (role) => (_req, res, next) => {
      if (role !== 'admin') return res.sendStatus(403);
      next();
    },
    appUrl: 'https://hal.example/',
  });
  return { app, config };
}

describe('public community link safety middleware', () => {
  it('marks preview-host visitors and leaves ordinary traffic unchanged', async () => {
    const { app } = setup();
    const ordinary = await request(app).get('/api/_test/public').expect(200);
    expect(ordinary.body.publicVisitor).toBe(false);
    expect(ordinary.headers['x-hal-sandbox']).toBeUndefined();

    const publicVisit = await request(app)
      .get('/api/_test/public')
      .set('host', 'community.hal.test')
      .expect(200);
    expect(publicVisit.body.publicVisitor).toBe(true);
    expect(publicVisit.headers['x-hal-sandbox']).toBe('community-preview');
  });

  it('applies the configured per-IP request limit to preview visitors', async () => {
    const { app } = setup({ rateLimitPerMinute: 1 });
    const first = request(app)
      .get('/api/_test/public')
      .set('host', 'community.hal.test')
      .set('cf-connecting-ip', '203.0.113.44');
    const second = request(app)
      .get('/api/_test/public')
      .set('host', 'community.hal.test')
      .set('cf-connecting-ip', '203.0.113.44');

    await first.expect(200);
    const limited = await second.expect(429);
    expect(limited.body.error).toBe('Rate Limit Reached');
  });

  it('applies the AI quota separately from the general request limit', async () => {
    const { app } = setup({ aiLimitPerTenMin: 1 });
    const first = request(app)
      .post('/api/ai/generate')
      .set('host', 'community.hal.test')
      .set('cf-connecting-ip', '203.0.113.45');
    const second = request(app)
      .post('/api/ai/generate')
      .set('host', 'community.hal.test')
      .set('cf-connecting-ip', '203.0.113.45');

    await first.expect(200);
    const limited = await second.expect(429);
    expect(limited.body.error).toBe('AI Quota Shield Active');
  });

  it('blocks destructive DELETE operations in the safe sandbox', async () => {
    const { app } = setup();
    const response = await request(app)
      .delete('/api/contractors/test')
      .set('host', 'community.hal.test')
      .expect(403);
    expect(response.body.error).toBe('Restricted in Sandbox Mode');
  });

  it('does not apply the preview kill switch to health checks', async () => {
    const { app } = setup({ mode: 'disabled' });
    app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
    const response = await request(app)
      .get('/api/health')
      .set('host', 'community.hal.test')
      .expect(200);
    expect(response.body.status).toBe('ok');
  });

  it('deactivates public API links without affecting private traffic', async () => {
    const { app } = setup({ mode: 'disabled' });
    const blocked = await request(app)
      .get('/api/_test/public')
      .set('host', 'community.hal.test')
      .expect(403);
    expect(blocked.body.error).toBe('Link Deactivated');

    const privateTraffic = await request(app).get('/api/_test/public').expect(200);
    expect(privateTraffic.body.publicVisitor).toBe(false);
  });

  it('recognises Reddit referrals as public visitors', async () => {
    const { app } = setup();
    const response = await request(app)
      .get('/api/_test/public')
      .set('referer', 'https://www.reddit.com/r/example')
      .expect(200);
    expect(response.body.publicVisitor).toBe(true);
    expect(response.headers['x-hal-sandbox']).toBe('community-preview');
  });

  it('exposes and updates public-link settings through the admin route', async () => {
    const { app, config } = setup();
    const status = await request(app).get('/api/public-link/status').expect(200);
    expect(status.body).toMatchObject({
      mode: 'safe_sandbox',
      rateLimitPerMinute: 60,
      aiLimitPerTenMin: 5,
      sharedUrl: 'https://hal.example/',
      isSafeDemoActive: true,
    });

    const updated = await request(app)
      .post('/api/public-link/mode')
      .send({ mode: 'disabled' })
      .expect(200);
    expect(updated.body).toEqual({ success: true, mode: 'disabled' });
    expect(config.mode).toBe('disabled');
  });
});
