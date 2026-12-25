import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Bridges async handlers into Express 4's callback error pipeline.
 * Async route modules should use this wrapper so rejected promises reach
 * the shared error boundary instead of becoming unhandled rejections.
 */
export function asyncRoute(
  handler: (req: Request, res: Response, next: NextFunction) => unknown
): RequestHandler {
  return (req, res, next) => {
    void Promise.resolve()
      .then(() => handler(req, res, next))
      .catch(next);
  };
}
