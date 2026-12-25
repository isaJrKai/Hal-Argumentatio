import type { Express } from 'express';
import type { Server } from 'node:http';

export function listenHttpServer(
  app: Express,
  port: number,
  host: string,
  onListening?: () => void
): Server {
  return app.listen(port, host, onListening);
}
