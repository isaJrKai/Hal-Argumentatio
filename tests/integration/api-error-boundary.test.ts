import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app/createApp';
import { HttpError, registerApiErrorHandlers } from '../../src/app/errors';
import { asyncRoute } from '../../src/app/routeHelpers';

describe('API error boundary', () => {
  it('converts typed application errors into a safe response with request ID', async () => {
    const app = createApp();
    app.get('/api/_test/known-error', asyncRoute(async () => {
      throw new HttpError(409, 'STATE_CONFLICT', 'The requested transition is not permitted.');
    }));
    registerApiErrorHandlers(app);

    const response = await request(app).get('/api/_test/known-error').expect(409);
    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'STATE_CONFLICT',
        message: 'The requested transition is not permitted.',
      },
    });
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
  });

  it('does not expose unknown exception messages or secrets', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp();
    app.get('/api/_test/unexpected-error', asyncRoute(async () => {
      throw new Error('postgres://service-user:private-secret@db.internal');
    }));
    registerApiErrorHandlers(app);

    try {
      const response = await request(app).get('/api/_test/unexpected-error').expect(500);
      const body = JSON.stringify(response.body);
      expect(body).not.toContain('private-secret');
      expect(body).not.toContain('db.internal');
      expect(response.body.error.code).toBe('INTERNAL_ERROR');
      expect(log).toHaveBeenCalledWith('[HAL HTTP] Request failed.', expect.objectContaining({
        requestId: response.body.requestId,
        statusCode: 500,
        code: 'INTERNAL_ERROR',
      }));
      expect(JSON.stringify(log.mock.calls)).not.toContain('private-secret');
    } finally {
      log.mockRestore();
    }
  });

  it('returns JSON 404 for unknown API paths', async () => {
    const app = createApp();
    registerApiErrorHandlers(app);
    const response = await request(app).get('/api/_test/not-registered').expect(404);
    expect(response.body.error.code).toBe('API_ROUTE_NOT_FOUND');
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
  });

  it('passes errors from async handlers to the next Express error handler', async () => {
    const app = createApp();
    app.get('/api/_test/error-pipeline', asyncRoute(async () => {
      throw new HttpError(422, 'INPUT_INVALID', 'The input is invalid.');
    }));
    registerApiErrorHandlers(app);
    const response = await request(app).get('/api/_test/error-pipeline').expect(422);
    expect(response.body.error.code).toBe('INPUT_INVALID');
  });
});
