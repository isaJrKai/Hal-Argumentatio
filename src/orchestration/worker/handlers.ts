import type { Pool, PoolClient } from 'pg';

export interface WorkflowHandlerContext {
  contractorId: string;
  workerId: string;
  workflowRunId: string;
  workflowStepId: string;
  correlationId: string;
  attempt: number;
}

export interface WorkflowHandlerResult {
  output: Record<string, unknown>;
  evidence?: Record<string, unknown>;
}

export type WorkflowCapabilityHandler = (
  pool: Pick<Pool, 'connect' | 'query'>,
  context: WorkflowHandlerContext,
  input: unknown
) => Promise<WorkflowHandlerResult>;

export type WorkflowHandlerRegistry = ReadonlyMap<string, WorkflowCapabilityHandler>;

interface TaskInput {
  title: string;
  taskType: string;
  description?: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  entityType?: string;
  entityId?: string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function validateTaskInput(value: unknown): TaskInput {
  if (!isPlainRecord(value)) throw new Error('Task input must be a JSON object.');
  const allowed = new Set(['title', 'taskType', 'description', 'priority', 'entityType', 'entityId']);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) throw new Error('Task input contains an unsupported field.');
  }

  const title = value.title;
  const taskType = value.taskType;
  const description = value.description;
  const priority = value.priority ?? 'normal';
  const entityType = value.entityType;
  const entityId = value.entityId;

  if (typeof title !== 'string' || !title.trim() || title.trim().length > 160) {
    throw new Error('Task title must contain between 1 and 160 characters.');
  }
  if (typeof taskType !== 'string' || !/^[a-z][a-z0-9_]{0,39}$/.test(taskType)) {
    throw new Error('Task type must be a lowercase identifier.');
  }
  if (description !== undefined && (typeof description !== 'string' || description.length > 3000)) {
    throw new Error('Task description must be 3000 characters or fewer.');
  }
  if (!['low', 'normal', 'high', 'urgent'].includes(String(priority))) {
    throw new Error('Task priority is invalid.');
  }
  if ((entityType === undefined) !== (entityId === undefined)) {
    throw new Error('Task entity type and entity ID must be supplied together.');
  }
  if (entityType !== undefined && (
    typeof entityType !== 'string' ||
    !['lead', 'campaign', 'client', 'workflow'].includes(entityType)
  )) {
    throw new Error('Task entity type is not supported.');
  }
  if (entityId !== undefined && (
    typeof entityId !== 'string' ||
    !entityId.trim() ||
    entityId.length > 160
  )) {
    throw new Error('Task entity ID is invalid.');
  }

  return {
    title: title.trim(),
    taskType,
    ...(typeof description === 'string' && description.length > 0 ? { description } : {}),
    priority: priority as TaskInput['priority'],
    ...(typeof entityType === 'string' ? { entityType } : {}),
    ...(typeof entityId === 'string' ? { entityId } : {}),
  };
}

async function readWorkspaceContext(
  pool: Pick<Pool, 'connect' | 'query'>,
  context: WorkflowHandlerContext
): Promise<WorkflowHandlerResult> {
  const result = await pool.query<{
    id: string;
    company_name: string;
    city: string;
    service_type: string;
    role: string;
    account_status: string;
  }>(
    `SELECT id, company_name, city, service_type, role, account_status
     FROM contractors
     WHERE id = $1 AND account_status = 'active'`,
    [context.contractorId]
  );
  const workspace = result.rows[0];
  if (!workspace) throw new Error('Workspace is unavailable or inactive.');

  return {
    output: {
      workspace: {
        id: workspace.id,
        name: workspace.company_name,
        city: workspace.city,
        serviceType: workspace.service_type,
        role: workspace.role,
        status: workspace.account_status,
      },
    },
    evidence: { source: 'contractors', tenantScoped: true },
  };
}

async function createInternalTask(
  pool: Pick<Pool, 'connect' | 'query'>,
  context: WorkflowHandlerContext,
  value: unknown
): Promise<WorkflowHandlerResult> {
  const task = validateTaskInput(value);
  const client: PoolClient = await pool.connect();
  const taskId = `workflow-task:${context.workflowStepId}`;
  const eventId = `workflow-event:${context.workflowStepId}`;

  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO work_tasks (
        id, contractor_id, task_type, title, description, status, priority,
        assigned_worker, entity_type, entity_id, correlation_id, input,
        attempt_count, max_attempts, requires_approval, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, 'queued', $6, 'human', $7, $8, $9, $10::jsonb,
        0, 3, false, NOW(), NOW()
      )
      ON CONFLICT (id) DO NOTHING`,
      [
        taskId,
        context.contractorId,
        task.taskType,
        task.title,
        task.description || null,
        task.priority,
        task.entityType || null,
        task.entityId || null,
        context.correlationId,
        JSON.stringify(task),
      ]
    );

    const persisted = await client.query<{
      contractor_id: string;
      title: string;
      status: string;
      task_type: string;
      input: Record<string, unknown> | null;
    }>(
      'SELECT contractor_id, title, status, task_type, input FROM work_tasks WHERE id = $1',
      [taskId]
    );
    const record = persisted.rows[0];
    if (!record || record.contractor_id !== context.contractorId) {
      throw new Error('Task idempotency conflict crossed a workspace boundary.');
    }
    const storedInput = record.input;
    if (
      record.title !== task.title ||
      record.task_type !== task.taskType ||
      !storedInput ||
      storedInput.title !== task.title ||
      storedInput.taskType !== task.taskType ||
      (storedInput.description ?? undefined) !== (task.description ?? undefined) ||
      (storedInput.priority ?? 'normal') !== task.priority ||
      (storedInput.entityType ?? undefined) !== (task.entityType ?? undefined) ||
      (storedInput.entityId ?? undefined) !== (task.entityId ?? undefined)
    ) {
      throw new Error('Deterministic task identifier already exists with a different payload.');
    }

    await client.query(
      `INSERT INTO work_events (
        id, contractor_id, event_type, entity_type, entity_id,
        actor_type, actor_id, source_module, correlation_id, summary, payload,
        occurred_at, created_at
      ) VALUES (
        $1, $2, 'workflow_task_created', 'work_task', $3,
        'system', $4, 'orchestration', $5, $6, $7::jsonb, NOW(), NOW()
      )
      ON CONFLICT (id) DO NOTHING`,
      [
        eventId,
        context.contractorId,
        taskId,
        context.workerId,
        context.correlationId,
        'Internal work task created by an approved orchestration capability.',
        JSON.stringify({
          workflowRunId: context.workflowRunId,
          workflowStepId: context.workflowStepId,
          taskType: task.taskType,
          priority: task.priority,
        }),
      ]
    );

    await client.query('COMMIT');
    return {
      output: { taskId, title: record.title, status: record.status },
      evidence: {
        taskId,
        workEventId: eventId,
        tenantScoped: true,
        externalCommunication: false,
      },
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function createDefaultWorkflowHandlers(): WorkflowHandlerRegistry {
  return new Map<string, WorkflowCapabilityHandler>([
    ['workspace_context_read', async (pool, context) => readWorkspaceContext(pool, context)],
    ['task_create', async (pool, context, input) => createInternalTask(pool, context, input)],
  ]);
}
