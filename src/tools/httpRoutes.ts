import { randomUUID } from 'node:crypto';
import type { Express, Request, RequestHandler } from 'express';
import { createPool } from '../db/index';
import { PostgresToolStore } from './postgresStore';
import { executeRegisteredTool } from './executionService';
import { getToolDefinition, listToolDefinitions } from './registry';

interface AuthenticatedRequest extends Request {
  contractorId?: string;
  contractorRole?: 'admin' | 'user';
}

function responseStatus(status: string): number {
  switch (status) {
    case 'invalid_input': return 400;
    case 'denied': return 403;
    case 'awaiting_approval': return 202;
    case 'unavailable': return 503;
    case 'timeout': return 504;
    case 'budget_exceeded': return 429;
    default: return 200;
  }
}

export function registerToolRoutes(app: Express, authenticate: RequestHandler): void {
  app.get('/api/tools', authenticate, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ tools: listToolDefinitions() });
  });

  app.get('/api/tools/runs', authenticate, async (req, res) => {
    const workspaceId = (req as AuthenticatedRequest).contractorId;
    if (!workspaceId) return res.status(401).json({ error: 'Authenticated workspace is missing.' });
    try {
      const store = new PostgresToolStore(createPool());
      const runs = await store.listRecentRuns(workspaceId, Number(req.query.limit ?? 25));
      return res.setHeader('Cache-Control', 'no-store').json({ runs });
    } catch (error) {
      console.error('[HAL tools] Failed to read tool history.', error);
      return res.status(503).json({ error: 'Tool history is temporarily unavailable.' });
    }
  });

  app.post('/api/tools/:id/run', authenticate, async (req, res) => {
    const workspaceId = (req as AuthenticatedRequest).contractorId;
    if (!workspaceId) return res.status(401).json({ error: 'Authenticated workspace is missing.' });
    const tool = getToolDefinition(req.params.id);
    if (!tool) return res.status(404).json({ error: 'Tool is not available.' });

    const suppliedKey = req.get('Idempotency-Key');
    const idempotencyKey = suppliedKey?.trim() || randomUUID();
    if (idempotencyKey.length < 8 || idempotencyKey.length > 180) {
      return res.status(400).json({ error: 'Idempotency-Key must be between 8 and 180 characters.' });
    }

    const actor = {
      type: 'human' as const,
      id: workspaceId,
      permissions: [] as string[],
    };
    const startedAt = Date.now();
    try {
      const result = await executeRegisteredTool({
        toolId: tool.id,
        input: req.body?.input ?? {},
        identity: {
          workspaceId,
          actor,
          correlationId: req.get('X-Correlation-Id')?.trim() || randomUUID(),
          idempotencyKey,
        },
      });
      const elapsedMs = Math.max(0, Date.now() - startedAt);
      const status = responseStatus(result.status);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(status).json({
        ...result,
        execution: {
          elapsedMs,
          costUnits: result.status === 'ok' ? result.costUnits : 0,
          evidenceCount: result.status === 'ok' ? result.evidence.length : 0,
          truthMode: tool.truthMode,
        },
      });
    } catch (error) {
      console.error('[HAL tools] Execution failed before a governed result was returned.', error);
      return res.status(503).json({ error: 'The governed tool runtime is temporarily unavailable.' });
    }
  });
}
