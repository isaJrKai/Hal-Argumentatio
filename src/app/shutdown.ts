import type { Server } from 'node:http';

export async function closeHttpServer(
  server: Server,
  closeResources: () => Promise<void>,
  gracePeriodMs = 30_000
): Promise<void> {
  const forceCloseTimer = setTimeout(() => {
    // SSE and other long-lived sockets must not prevent a deployment from
    // terminating forever after the advertised drain window.
    server.closeAllConnections?.();
  }, Math.max(1_000, gracePeriodMs));
  forceCloseTimer.unref();

  try {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await closeResources();
  } finally {
    clearTimeout(forceCloseTimer);
  }
}

/**
 * Registers one idempotent SIGTERM/SIGINT drain path. The returned function
 * removes the listeners, which keeps tests and embedded hosts deterministic.
 */
export function registerGracefulShutdown(
  server: Server,
  closeResources: () => Promise<void>,
  gracePeriodMs = 30_000
): () => void {
  let shutdownStarted = false;

  const beginShutdown = (signal: NodeJS.Signals) => {
    if (shutdownStarted) return;
    shutdownStarted = true;
    console.info('[HAL shutdown] Draining HTTP server.', { signal, gracePeriodMs });

    void closeHttpServer(server, closeResources, gracePeriodMs).catch((error) => {
      process.exitCode = 1;
      console.error('[HAL shutdown] Resource cleanup failed.', {
        signal,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
    });
  };

  const onSigterm = () => beginShutdown('SIGTERM');
  const onSigint = () => beginShutdown('SIGINT');
  process.once('SIGTERM', onSigterm);
  process.once('SIGINT', onSigint);

  return () => {
    process.removeListener('SIGTERM', onSigterm);
    process.removeListener('SIGINT', onSigint);
  };
}
