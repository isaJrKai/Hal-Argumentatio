import type { RequestHandler } from 'express';

export function resolveAllowedOrigins(configuration: string): ReadonlySet<string> {
  const allowed = new Set<string>();
  for (const candidate of String(configuration || '').split(',').map((value) => value.trim()).filter(Boolean)) {
    try {
      const parsed = new URL(candidate);
      const localDevelopmentOrigin =
        parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol !== 'https:' && !localDevelopmentOrigin) continue;
      allowed.add(parsed.origin);
    } catch {
      // Invalid entries are ignored; malformed configuration must not broaden CORS.
    }
  }
  return allowed;
}

export function createCorsMiddleware(allowedOrigins: ReadonlySet<string>): RequestHandler {
  return (req, res, next) => {
    const origin = req.headers.origin;
    res.header('Vary', 'Origin');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.header(
      'Access-Control-Allow-Headers',
      'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Active-AI, Cache-Control, X-HAL-MCP-Secret'
    );
    res.header('Access-Control-Expose-Headers', 'X-Request-Id');
    res.header('Access-Control-Max-Age', '86400');

    if (origin && allowedOrigins.has(origin)) {
      res.header('Access-Control-Allow-Origin', origin);
    } else if (origin && req.method === 'OPTIONS') {
      return res.sendStatus(403);
    }

    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  };
}
