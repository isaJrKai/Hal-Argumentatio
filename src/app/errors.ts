import type { ErrorRequestHandler, Express, RequestHandler } from 'express';
import { getRequestContext } from './requestContext';

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    public readonly safeMessage: string
  ) {
    super(safeMessage);
    this.name = 'HttpError';
  }
}

const apiNotFoundHandler: RequestHandler = (req, res) => {
  const requestId = getRequestContext()?.requestId;
  res.status(404).json({
    success: false,
    error: {
      code: 'API_ROUTE_NOT_FOUND',
      message: 'API route not found.',
      requestId,
    },
    requestId,
  });
};

const safeErrorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const known = error instanceof HttpError;
  const statusCode = known && error.statusCode >= 400 && error.statusCode <= 599
    ? error.statusCode
    : 500;
  const code = known ? error.code : 'INTERNAL_ERROR';
  const message = known ? error.safeMessage : 'The request could not be completed.';
  const requestId = getRequestContext()?.requestId;

  // Log identifiers and error class only. Error messages may contain provider
  // payloads, connection details, PII or credentials and are intentionally omitted.
  console.error('[HAL HTTP] Request failed.', {
    requestId,
    method: req.method,
    path: req.path,
    statusCode,
    code,
    errorName: error instanceof Error ? error.name : 'UnknownError',
  });

  res.status(statusCode).json({
    success: false,
    error: { code, message, requestId },
    requestId,
  });
};

export function registerApiErrorHandlers(app: Express): void {
  app.use('/api', apiNotFoundHandler);
  app.use(safeErrorHandler);
}
