import express, { type Express } from 'express';
import { requestContextMiddleware } from './requestContext';

export interface CreateAppOptions {
  jsonLimit?: string;
  urlencodedLimit?: string;
}

/**
 * Constructs the HTTP boundary and its transport-level middleware.
 *
 * Domain routes are registered by the composition root after this function
 * returns. This keeps Express construction and request context out of domain
 * handlers while preserving the existing route contract during extraction.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.use(requestContextMiddleware);
  app.use(express.json({
    limit: options.jsonLimit || '100kb',
    verify: (req, _res, buffer) => {
      (req as typeof req & { rawBody?: Buffer }).rawBody = Buffer.from(buffer);
    },
  }));
  app.use(express.urlencoded({
    extended: false,
    limit: options.urlencodedLimit || '100kb',
  }));

  return app;
}
