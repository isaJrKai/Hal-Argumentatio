import { randomUUID } from 'node:crypto';
import { createPool, db as pgDb } from '../db/index';
import { recordWorkEvent } from '../lib/workLedger';
import { PostgresBudgetMeter } from './postgresBudget';
import { createGuardedFetch } from './guardedFetch';
import { PostgresToolPolicy } from './postgresPolicy';
import { PostgresToolStore } from './postgresStore';
import { getToolDefinition } from './registry';
import { runTool } from './runtime';
import type { ToolActor, ToolExecutionResult, ToolDefinition } from './types';
import type { ToolRunIdentity } from './runtime';

const logger = {
  info: (message: string, context?: Record<string, unknown>) => console.info('[HAL tool]', message, context ?? {}),
  warn: (message: string, context?: Record<string, unknown>) => console.warn('[HAL tool]', message, context ?? {}),
  error: (message: string, context?: Record<string, unknown>) => console.error('[HAL tool]', message, context ?? {}),
};

export interface RegisteredToolRunInput {
  toolId: string;
  input: unknown;
  identity: ToolRunIdentity;
  actor?: ToolActor;
}

/** Shared governed execution entry point for HTTP, MCP and internal adapters. */
export async function executeRegisteredTool(
  params: RegisteredToolRunInput,
): Promise<ToolExecutionResult<unknown>> {
  const registered = getToolDefinition(params.toolId);
  if (!registered) {
    return {
      status: 'unavailable',
      provider: 'HAL tool registry',
      reason: `Tool "${params.toolId}" is not registered.`,
      retryable: false,
    };
  }

  const pool = createPool();
  const budgetLimit = process.env.HAL_TOOL_DAILY_BUDGET_UNITS
    ? Number(process.env.HAL_TOOL_DAILY_BUDGET_UNITS)
    : 100;
  const store = new PostgresToolStore(pool);
  const budget = new PostgresBudgetMeter(pool, budgetLimit);
  const policy = new PostgresToolPolicy(pool);
  const actor = params.actor ?? params.identity.actor;

  return runTool(
    registered as unknown as ToolDefinition<unknown, unknown>,
    params.input,
    { ...params.identity, actor },
    {
      store,
      budget,
      policy,
      logger,
      createFetch: (input) => createGuardedFetch(input),
      emit: async (event, payload) => {
        try {
          const actorType = actor.type === 'workflow' ? 'system' : actor.type;
          await recordWorkEvent(pgDb, {
            contractorId: params.identity.workspaceId,
            eventType: event,
            entityType: 'tool_run',
            entityId: typeof payload.toolRunId === 'string' ? payload.toolRunId : null,
            actorType,
            actorId: actor.id,
            sourceModule: 'tool_runtime',
            correlationId: params.identity.correlationId,
            summary: event === 'tool.run_completed'
              ? `HAL tool ${registered.id} completed.`
              : `HAL tool ${registered.id} finished without a successful result.`,
            payload: {
              toolId: registered.id,
              toolRunId: typeof payload.toolRunId === 'string' ? payload.toolRunId : null,
              status: typeof payload.status === 'string' ? payload.status : null,
              durationMs: typeof payload.durationMs === 'number' ? payload.durationMs : null,
              costUnits: typeof payload.costUnits === 'number' ? payload.costUnits : null,
            },
          });
        } catch (error) {
          logger.error('Could not append the tool run event; the execution receipt remains authoritative.', {
            toolId: registered.id,
            error: error instanceof Error ? error.message : 'unknown',
          });
        }
      },
    },
  );
}
