import type { Express, Request, RequestHandler } from 'express';
import { getClientIp } from '../../lib/clientIp';
import { pruneBoundedMap } from '../../lib/boundedMap';

export interface PublicLinkConfig {
  mode: 'safe_sandbox' | 'disabled' | 'open';
  rateLimitPerMinute: number;
  aiLimitPerTenMin: number;
}

export interface PublicLinkRouteDependencies {
  authenticate: RequestHandler;
  requireRole: (role: 'admin' | 'user') => RequestHandler;
  appUrl?: string;
}

interface PublicIpRateRecord {
  count: number;
  resetAt: number;
  aiCount: number;
  aiResetAt: number;
}

export function createDefaultPublicLinkConfig(): PublicLinkConfig {
  return {
    mode: 'safe_sandbox',
    rateLimitPerMinute: 60,
    aiLimitPerTenMin: 5,
  };
}

export function createPublicLinkMiddleware(
  config: PublicLinkConfig,
  options: { publicDemoHost?: string; now?: () => number } = {}
): RequestHandler {
  const publicIpRateMap = new Map<string, PublicIpRateRecord>();
  let lastPruneAt = 0;
  const now = options.now || Date.now;

  const prune = (timestamp: number) => {
    if (timestamp - lastPruneAt < 60_000 && publicIpRateMap.size < 10_000) return;
    lastPruneAt = timestamp;
    pruneBoundedMap(
      publicIpRateMap,
      timestamp,
      (record) => Math.max(record.resetAt, record.aiResetAt),
      10_000
    );
  };

  return (req, res, next) => {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const referer = String(req.headers.referer || req.headers.referrer || '');

    // Authentication, health and event-stream routes must remain reachable.
    if (
      req.path.startsWith('/api/auth') ||
      req.path === '/api/health' ||
      req.path === '/api/events'
    ) {
      return next();
    }

    const explicitSharedHost =
      options.publicDemoHost || process.env.PUBLIC_DEMO_HOST || 'ais-pre-yhe6kkyk2vea7llaamk5bi';
    const isSharedPreview = host.includes(explicitSharedHost);
    const lowerReferer = referer.toLowerCase();
    const isRedditReferral =
      lowerReferer.includes('reddit.com') || lowerReferer.includes('redd.it');

    if (!isSharedPreview && !isRedditReferral) return next();

    (req as Request & { isPublicVisitor?: boolean }).isPublicVisitor = true;
    res.setHeader('X-HAL-Sandbox', 'community-preview');

    if (config.mode === 'disabled') {
      if (req.path.startsWith('/api')) {
        return res.status(403).json({
          error: 'Link Deactivated',
          message: 'This shared public link has been temporarily deactivated by the system owner.',
        });
      }

      return res.status(403).send(`
        <!DOCTYPE html>
        <html lang="en">
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Link Deactivated - HALBiz</title>
            <style>
              body { background-color: #0b0f17; color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
              .card { max-width: 480px; background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 32px; text-align: center; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.5); }
              .badge { display: inline-block; padding: 4px 12px; background: rgba(239, 68, 68, 0.1); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 9999px; font-size: 11px; font-family: monospace; font-weight: 700; text-transform: uppercase; margin-bottom: 16px; }
              h1 { font-size: 20px; font-weight: 600; margin: 0 0 12px 0; color: #ffffff; }
              p { font-size: 14px; color: #9ca3af; line-height: 1.6; margin: 0; }
              .footer { margin-top: 24px; padding-top: 16px; border-top: 1px solid #1f2937; font-size: 11px; color: #6b7280; font-family: monospace; }
            </style>
          </head>
          <body>
            <div class="card">
              <div class="badge">Access Restricted</div>
              <h1>Link Deactivated</h1>
              <p>This shared public link has been temporarily paused by the administrator.</p>
              <div class="footer">HALBiz Security Isolation • Error 403 Forbidden</div>
            </div>
          </body>
        </html>
      `);
    }

    if (config.mode === 'safe_sandbox') {
      const clientIp = getClientIp(req);
      const timestamp = now();
      prune(timestamp);
      let record = publicIpRateMap.get(clientIp);

      if (!record || timestamp > record.resetAt) {
        record = {
          count: 1,
          resetAt: timestamp + 60_000,
          aiCount: 0,
          aiResetAt: timestamp + 600_000,
        };
        publicIpRateMap.set(clientIp, record);
      } else {
        record.count += 1;
        if (record.count > config.rateLimitPerMinute) {
          return res.status(429).json({
            error: 'Rate Limit Reached',
            message: 'Community sandbox rate limit reached (60 req/min). Please pause for 30 seconds.',
          });
        }
      }

      const isAiEndpoint =
        req.path.includes('/ai/') ||
        req.path.includes('/consensus') ||
        req.path.includes('/hermes-lab') ||
        req.path.includes('/generate');

      if (isAiEndpoint && req.method === 'POST') {
        if (timestamp > record.aiResetAt) {
          record.aiCount = 1;
          record.aiResetAt = timestamp + 600_000;
        } else {
          record.aiCount += 1;
          if (record.aiCount > config.aiLimitPerTenMin) {
            return res.status(429).json({
              error: 'AI Quota Shield Active',
              message: 'Community AI generation limit reached for this session (5 calls per 10 minutes). Core dashboards and audit tools remain fully interactive.',
            });
          }
        }
      }

      if (
        req.method === 'DELETE' &&
        (req.path.includes('/contractors') ||
          req.path.includes('/purge') ||
          req.path.includes('/reset'))
      ) {
        return res.status(403).json({
          error: 'Restricted in Sandbox Mode',
          message: 'Destructive deletion operations are restricted for public testers to maintain ledger integrity.',
        });
      }
    }

    return next();
  };
}

export function registerPublicLinkRoutes(
  app: Express,
  config: PublicLinkConfig,
  dependencies: PublicLinkRouteDependencies
): void {
  app.get('/api/public-link/status', (_req, res) => {
    res.json({
      mode: config.mode,
      rateLimitPerMinute: config.rateLimitPerMinute,
      aiLimitPerTenMin: config.aiLimitPerTenMin,
      sharedUrl: dependencies.appUrl?.trim() || null,
      isSafeDemoActive: config.mode === 'safe_sandbox',
    });
  });

  app.post(
    '/api/public-link/mode',
    dependencies.authenticate,
    dependencies.requireRole('admin'),
    (req, res) => {
      const mode = req.body?.mode;
      if (mode === 'safe_sandbox' || mode === 'disabled' || mode === 'open') {
        config.mode = mode;
        return res.json({ success: true, mode: config.mode });
      }
      return res.status(400).json({ error: 'Invalid mode. Use safe_sandbox, disabled, or open' });
    }
  );
}
