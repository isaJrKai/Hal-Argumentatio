import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app/createApp';
import { listenHttpServer } from '../../src/app/httpServer';
import { closeHttpServer, registerGracefulShutdown } from '../../src/app/shutdown';

describe('HTTP server startup and graceful shutdown boundary', () => {
  it('starts on an ephemeral port and drains the listener before closing resources', async () => {
    const app = createApp();
    app.get('/_test/lifecycle', (_req, res) => res.json({ alive: true }));
    const server = listenHttpServer(app, 0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address() as AddressInfo;
    expect(address.port).toBeGreaterThan(0);

    const response = await request(`http://127.0.0.1:${address.port}`)
      .get('/_test/lifecycle')
      .expect(200);
    expect(response.body).toEqual({ alive: true });

    const cleanup = vi.fn().mockResolvedValue(undefined);
    await closeHttpServer(server, cleanup, 1_000);
    expect(server.listening).toBe(false);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('surfaces resource cleanup failures after the HTTP listener has closed', async () => {
    const app = createApp();
    const server = listenHttpServer(app, 0, '127.0.0.1');
    await once(server, 'listening');
    const cleanup = vi.fn().mockRejectedValue(new Error('database close failed'));

    await expect(closeHttpServer(server, cleanup, 1_000)).rejects.toThrow('database close failed');
    expect(server.listening).toBe(false);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('registers and can remove process signal handlers without leaking listeners', async () => {
    const app = createApp();
    const server = listenHttpServer(app, 0, '127.0.0.1');
    await once(server, 'listening');
    const beforeTerm = process.listenerCount('SIGTERM');
    const beforeInt = process.listenerCount('SIGINT');
    const dispose = registerGracefulShutdown(server, async () => undefined, 1_000);

    expect(process.listenerCount('SIGTERM')).toBe(beforeTerm + 1);
    expect(process.listenerCount('SIGINT')).toBe(beforeInt + 1);
    dispose();
    expect(process.listenerCount('SIGTERM')).toBe(beforeTerm);
    expect(process.listenerCount('SIGINT')).toBe(beforeInt);

    await closeHttpServer(server, async () => undefined, 1_000);
  });
});
