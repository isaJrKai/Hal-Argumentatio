import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app/createApp';
import { getRequestContext } from '../../src/app/requestContext';

describe('HTTP composition boundary and request context', () => {
  const app = createApp();
  app.get('/_test/context', (_req, res) => {
    res.json(getRequestContext());
  });

  afterEach(() => {
    // Each request receives a distinct AsyncLocalStorage scope; no shared state
    // needs to be reset between tests.
  });

  it('creates a request ID and returns it to the caller', async () => {
    const response = await request(app).get('/_test/context').expect(200);
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
    expect(response.body.correlationId).toBe(response.body.requestId);
    expect(response.body.method).toBe('GET');
  });

  it('preserves safe upstream request and correlation identifiers', async () => {
    const response = await request(app)
      .get('/_test/context')
      .set('x-request-id', 'gateway-req-0001')
      .set('x-correlation-id', 'workflow-run-0001')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('gateway-req-0001');
    expect(response.body.requestId).toBe('gateway-req-0001');
    expect(response.body.correlationId).toBe('workflow-run-0001');
  });

  it('does not reflect malformed or log-injection identifiers', async () => {
    const response = await request(app)
      .get('/_test/context')
      .set('x-request-id', 'bad\r\nforged-log-entry')
      .set('x-correlation-id', 'not valid spaces')
      .expect(200);

    expect(response.headers['x-request-id']).not.toContain('forged');
    expect(response.body.requestId).not.toContain('forged');
    expect(response.body.correlationId).toBe(response.body.requestId);
  });

  it('captures the original JSON payload for signed webhook verification', async () => {
    app.post('/_test/raw-body', (req, res) => {
      const rawBody = (req as typeof req & { rawBody?: Buffer }).rawBody;
      res.json({ captured: Boolean(rawBody), raw: rawBody?.toString('utf8') });
    });
    const body = '{"event":"delivery","safe":true}';
    const response = await request(app)
      .post('/_test/raw-body')
      .set('content-type', 'application/json')
      .send(body)
      .expect(200);
    expect(response.body).toEqual({ captured: true, raw: body });
  });
});
