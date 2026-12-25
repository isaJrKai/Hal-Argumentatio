import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

export interface RequestContext {
  requestId: string;
  correlationId: string;
  startedAt: number;
  method: string;
  path: string;
  /** Set only from authenticated server-side identity, never from request payloads. */
  workspaceId?: string;
  /** Set only from authenticated server-side identity. */
  actorId?: string;
}

const requestContextStorage = new AsyncLocalStorage<RequestContext>();
const SAFE_CONTEXT_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;

function readSafeContextId(value: string | undefined): string | undefined {
  if (!value || !SAFE_CONTEXT_ID.test(value)) return undefined;
  return value;
}

/**
 * Establishes per-request correlation state before body parsing or route logic.
 * Incoming IDs are accepted only when they match a bounded, log-safe alphabet.
 */
export const requestContextMiddleware: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const requestId = readSafeContextId(req.header('x-request-id')) || randomUUID();
  const correlationId = readSafeContextId(req.header('x-correlation-id')) || requestId;
  const context: RequestContext = {
    requestId,
    correlationId,
    startedAt: Date.now(),
    method: req.method,
    path: req.path,
  };

  res.setHeader('X-Request-Id', requestId);
  requestContextStorage.run(context, next);
};

export function getRequestContext(): Readonly<RequestContext> | undefined {
  return requestContextStorage.getStore();
}

/**
 * Adds identity already resolved by authentication middleware. Callers must
 * never pass fields taken directly from untrusted request bodies or headers.
 */
export function setAuthenticatedRequestActor(input: {
  workspaceId: string;
  actorId: string;
}): void {
  const context = requestContextStorage.getStore();
  if (!context) return;
  context.workspaceId = input.workspaceId;
  context.actorId = input.actorId;
}
