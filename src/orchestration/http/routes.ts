import { createHash, randomUUID } from 'node:crypto';
import type { Express, Request, Response, RequestHandler } from 'express';
import type { Pool, PoolClient } from 'pg';
import { canonicalJson } from '../domain/approval';
import { CAPABILITY_DEFINITIONS, type WorkspaceRole } from '../domain/capability';
import { evaluateCapabilityPolicy } from '../domain/policy';
import { validateWorkflowDefinition, WorkflowDefinitionError } from '../domain/workflowDefinition';
import type { WorkflowDefinition } from '../domain/workflowDefinition';
import { validateTaskInput } from '../worker/handlers';

const SAFE_WORKFLOW_HANDLERS = new Map<string, string>([
  ['workspace.context.read', 'workspace_context_read'],
  ['task.create', 'task_create'],
]);

interface OrchestrationRouteDependencies {
  authenticate: RequestHandler;
  getPostgresPool: () => Pool | null;
}

interface ActorContext {
  contractorId: string;
  actorId: string;
  role: WorkspaceRole;
}

interface EnabledCapability {
  capability_id: string;
  handler_name: string;
  max_attempts: number;
  requires_approval: boolean;
}

function actorContext(req: Request): ActorContext | null {
  const contractorId = (req as Request & { contractorId?: string }).contractorId;
  const rawRole = (req as Request & { contractorRole?: string }).contractorRole;
  if (!contractorId || typeof contractorId !== 'string') return null;
  const role: WorkspaceRole = rawRole === 'admin' ? 'admin' : 'user';
  return { contractorId, actorId: contractorId, role };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hash(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex');
}

export function isSameIdempotentRequest(
  storedInputHash: string | null | undefined,
  requestedInputHash: string
): boolean {
  return typeof storedInputHash === 'string' &&
    /^[a-f0-9]{64}$/.test(storedInputHash) &&
    storedInputHash === requestedInputHash;
}

function jsonBody(req: Request): Record<string, unknown> | null {
  return isPlainRecord(req.body) ? req.body : null;
}

async function getEnabledSafeCapabilities(
  client: Pick<PoolClient, 'query'>,
  contractorId: string,
  capabilityIds: string[]
): Promise<Map<string, EnabledCapability>> {
  const uniqueIds = [...new Set(capabilityIds)];
  if (uniqueIds.some((id) => !SAFE_WORKFLOW_HANDLERS.has(id))) {
    throw new Error('WORKFLOW_CAPABILITY_NOT_AVAILABLE');
  }

  const result = await client.query<EnabledCapability>(
    `SELECT DISTINCT ON (capability_id)
       capability_id, handler_name, max_attempts, requires_approval
     FROM capability_definitions
     WHERE enabled = true
       AND capability_id = ANY($1::text[])
       AND (contractor_id = $2 OR contractor_id IS NULL)
     ORDER BY capability_id,
       CASE WHEN contractor_id = $2 THEN 0 ELSE 1 END,
       version DESC`,
    [uniqueIds, contractorId]
  );

  const found = new Map(result.rows.map((row) => [row.capability_id, row]));
  for (const capabilityId of uniqueIds) {
    const capability = found.get(capabilityId);
    if (!capability || capability.handler_name !== SAFE_WORKFLOW_HANDLERS.get(capabilityId)) {
      throw new Error('WORKFLOW_CAPABILITY_NOT_ENABLED');
    }
    if (capability.requires_approval) {
      throw new Error('WORKFLOW_CAPABILITY_REQUIRES_APPROVAL');
    }
  }
  return found;
}

function verifyPolicy(definition: WorkflowDefinition, actor: ActorContext): void {
  for (const step of definition.steps) {
    const registered = CAPABILITY_DEFINITIONS[step.capability];
    if (!registered || !SAFE_WORKFLOW_HANDLERS.has(step.capability)) {
      throw new Error('WORKFLOW_CAPABILITY_NOT_AVAILABLE');
    }
    if (step.capability === 'task.create') validateTaskInput(step.input);
    if (step.capability === 'workspace.context.read' && Object.keys(step.input).length > 0) {
      throw new Error('WORKSPACE_CONTEXT_INPUT_NOT_SUPPORTED');
    }
    const decision = evaluateCapabilityPolicy({
      workspaceId: actor.contractorId,
      actor: { type: 'human', id: actor.actorId, role: actor.role },
      capabilityId: step.capability,
    });
    if (decision.decision !== 'allow') {
      throw new Error('WORKFLOW_CAPABILITY_POLICY_BLOCKED');
    }
  }
}

function normalizeDefinition(input: unknown): WorkflowDefinition {
  const parsed = validateWorkflowDefinition(input);
  return parsed;
}

function serializeDefinition(definition: WorkflowDefinition): Record<string, unknown> {
  return {
    key: definition.key,
    version: definition.version,
    name: definition.name,
    ...(definition.description ? { description: definition.description } : {}),
    trigger: definition.trigger,
    steps: definition.steps,
  };
}

function sendRouteError(res: Response, error: unknown): Response {
  const code = error instanceof Error ? error.message : '';
  if (error instanceof WorkflowDefinitionError) {
    return res.status(400).json({
      error: 'Invalid workflow definition.',
      issues: error.issues,
    });
  }
  if (code === 'WORKFLOW_CAPABILITY_NOT_AVAILABLE') {
    return res.status(400).json({ error: 'This workflow contains a capability that is not supported by the safe worker runtime.' });
  }
  if (code === 'WORKFLOW_CAPABILITY_NOT_ENABLED') {
    return res.status(409).json({ error: 'A required workflow capability is not enabled for this workspace.' });
  }
  if (code === 'WORKFLOW_CAPABILITY_REQUIRES_APPROVAL') {
    return res.status(409).json({ error: 'This workflow requires approval handling that is not enabled in the current safe runtime.' });
  }
  if (code === 'WORKFLOW_CAPABILITY_POLICY_BLOCKED') {
    return res.status(403).json({ error: 'Workspace policy does not allow one of the workflow capabilities.' });
  }
  if (code === 'WORKSPACE_CONTEXT_INPUT_NOT_SUPPORTED') {
    return res.status(400).json({ error: 'Workspace context read does not accept custom input.' });
  }
  return res.status(500).json({ error: 'The orchestration request could not be completed.' });
}

function requireActor(req: Request, res: Response): ActorContext | null {
  const actor = actorContext(req);
  if (!actor) {
    res.status(401).json({ error: 'An authenticated workspace context is required.' });
    return null;
  }
  return actor;
}

export function registerOrchestrationRoutes(
  app: Express,
  dependencies: OrchestrationRouteDependencies
): void {
  const { authenticate, getPostgresPool } = dependencies;

  app.get('/api/orchestration/capabilities', authenticate, async (req, res) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    const pool = getPostgresPool();
    if (!pool) return res.status(503).json({ error: 'PostgreSQL is unavailable.' });

    try {
      const result = await pool.query<EnabledCapability>(
        `SELECT DISTINCT ON (capability_id)
           capability_id, handler_name, max_attempts, requires_approval
         FROM capability_definitions
         WHERE contractor_id = $1 OR contractor_id IS NULL
         ORDER BY capability_id,
           CASE WHEN contractor_id = $1 THEN 0 ELSE 1 END,
           version DESC`,
        [actor.contractorId]
      );
      const available = new Map(result.rows.map((row) => [row.capability_id, row]));
      return res.json({
        capabilities: [...SAFE_WORKFLOW_HANDLERS.keys()].map((id) => ({
          id,
          description: CAPABILITY_DEFINITIONS[id as keyof typeof CAPABILITY_DEFINITIONS].description,
          enabled: available.get(id)?.handler_name === SAFE_WORKFLOW_HANDLERS.get(id) &&
            available.get(id)?.requires_approval === false,
        })),
        externalMessagingEnabled: false,
      });
    } catch {
      return res.status(503).json({ error: 'Capability registry is unavailable.' });
    }
  });

  app.get('/api/orchestration/workflows', authenticate, async (req, res) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    const pool = getPostgresPool();
    if (!pool) return res.status(503).json({ error: 'PostgreSQL is unavailable.' });

    try {
      const result = await pool.query(
        `SELECT id, workflow_key, version, name, description, status,
          definition_hash, created_at, activated_at
         FROM workflow_definitions
         WHERE contractor_id = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [actor.contractorId]
      );
      return res.json({ workflows: result.rows });
    } catch {
      return res.status(503).json({ error: 'Workflow definitions are unavailable.' });
    }
  });

  app.post('/api/orchestration/workflows', authenticate, async (req, res) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    const body = jsonBody(req);
    if (!body) return res.status(400).json({ error: 'A JSON object is required.' });
    const pool = getPostgresPool();
    if (!pool) return res.status(503).json({ error: 'PostgreSQL is unavailable.' });

    try {
      const definition = normalizeDefinition(body);
      verifyPolicy(definition, actor);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await getEnabledSafeCapabilities(
          client,
          actor.contractorId,
          definition.steps.map((step) => step.capability)
        );
        const id = randomUUID();
        const stored = serializeDefinition(definition);
        const inserted = await client.query(
          `INSERT INTO workflow_definitions (
            id, contractor_id, workflow_key, version, name, description,
            status, definition_json, definition_hash, created_by
          ) VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7::jsonb, $8, $9)
          RETURNING id, workflow_key, version, name, description, status,
            definition_hash, created_at`,
          [
            id,
            actor.contractorId,
            definition.key,
            definition.version,
            definition.name,
            definition.description || null,
            JSON.stringify(stored),
            definition.definitionHash,
            actor.actorId,
          ]
        );
        await client.query('COMMIT');
        return res.status(201).json({ workflow: inserted.rows[0] });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      return sendRouteError(res, error);
    }
  });

  app.post('/api/orchestration/workflows/:workflowId/activate', authenticate, async (req, res) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (actor.role !== 'admin') return res.status(403).json({ error: 'Workspace admin access is required to activate workflows.' });
    const pool = getPostgresPool();
    if (!pool) return res.status(503).json({ error: 'PostgreSQL is unavailable.' });

    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const selected = await client.query<{
          id: string;
          definition_json: unknown;
          definition_hash: string;
          status: string;
        }>(
          `SELECT id, definition_json, definition_hash, status
           FROM workflow_definitions
           WHERE id = $1 AND contractor_id = $2
           FOR UPDATE`,
          [req.params.workflowId, actor.contractorId]
        );
        const row = selected.rows[0];
        if (!row) {
          await client.query('ROLLBACK');
          return res.status(404).json({ error: 'Workflow not found.' });
        }
        if (row.status !== 'draft') {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'Only draft workflow definitions can be activated.' });
        }
        const definition = normalizeDefinition(row.definition_json);
        if (definition.definitionHash !== row.definition_hash) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'Workflow definition integrity check failed.' });
        }
        verifyPolicy(definition, actor);
        await getEnabledSafeCapabilities(client, actor.contractorId, definition.steps.map((step) => step.capability));
        const updated = await client.query(
          `UPDATE workflow_definitions
           SET status = 'active', activated_at = NOW()
           WHERE id = $1 AND contractor_id = $2 AND status = 'draft'
           RETURNING id, status, activated_at`,
          [row.id, actor.contractorId]
        );
        await client.query('COMMIT');
        return res.json({ workflow: updated.rows[0] });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      return sendRouteError(res, error);
    }
  });

  app.post('/api/orchestration/workflows/:workflowId/runs', authenticate, async (req, res) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    const body = jsonBody(req) || {};
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > 32 * 1024) {
      return res.status(413).json({ error: 'Workflow run input is too large.' });
    }
    const idempotencyKey = req.header('Idempotency-Key') || '';
    if (!/^[A-Za-z0-9._:-]{8,200}$/.test(idempotencyKey)) {
      return res.status(400).json({ error: 'A valid Idempotency-Key header is required.' });
    }
    const pool = getPostgresPool();
    if (!pool) return res.status(503).json({ error: 'PostgreSQL is unavailable.' });
    const commandInput = { workflowId: req.params.workflowId, input: body };
    const commandHash = hash(commandInput);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query<{
        id: string;
        status: string;
        input_hash: string | null;
      }>(
        `SELECT r.id, r.status, c.input_hash
         FROM workflow_runs r
         LEFT JOIN commands c
           ON c.workflow_run_id = r.id AND c.contractor_id = r.contractor_id
         WHERE r.contractor_id = $1 AND r.idempotency_key = $2
         LIMIT 1`,
        [actor.contractorId, idempotencyKey]
      );
      if (existing.rows[0]) {
        if (!isSameIdempotentRequest(existing.rows[0].input_hash, commandHash)) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            error: 'This Idempotency-Key was already used with a different workflow or input.',
            code: 'IDEMPOTENCY_KEY_REUSED',
          });
        }
        await client.query('COMMIT');
        return res.status(200).json({
          run: { id: existing.rows[0].id, status: existing.rows[0].status },
          idempotentReplay: true,
        });
      }

      const selected = await client.query<{
        id: string;
        workflow_key: string;
        version: number;
        definition_json: unknown;
        definition_hash: string;
        status: string;
      }>(
        `SELECT id, workflow_key, version, definition_json, definition_hash, status
         FROM workflow_definitions
         WHERE id = $1 AND contractor_id = $2
         FOR UPDATE`,
        [req.params.workflowId, actor.contractorId]
      );
      const row = selected.rows[0];
      if (!row) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Workflow not found.' });
      }
      if (row.status !== 'active') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Only active workflows can be executed.' });
      }

      const definition = normalizeDefinition(row.definition_json);
      if (definition.definitionHash !== row.definition_hash) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Workflow definition integrity check failed.' });
      }
      verifyPolicy(definition, actor);
      const capabilities = await getEnabledSafeCapabilities(
        client,
        actor.contractorId,
        definition.steps.map((step) => step.capability)
      );

      const runId = randomUUID();
      const commandId = randomUUID();
      const correlationId = randomUUID();
      const firstCapability = definition.steps[0].capability;
      await client.query(
        `INSERT INTO workflow_runs (
          id, contractor_id, definition_id, definition_version, trigger_type,
          trigger_id, correlation_id, idempotency_key, status, input_json,
          context_json, created_by_type, created_by_id, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, 'api', $5, $6, $7, 'queued', $8::jsonb,
          $9::jsonb, 'human', $10, NOW(), NOW())`,
        [
          runId,
          actor.contractorId,
          row.id,
          row.version,
          req.header('X-Trigger-Id') || null,
          correlationId,
          idempotencyKey,
          JSON.stringify(body),
          JSON.stringify({ actorId: actor.actorId, workflowKey: row.workflow_key }),
          actor.actorId,
        ]
      );
      await client.query(
        `INSERT INTO commands (
          id, contractor_id, capability_id, requested_by_type, requested_by_id,
          source, correlation_id, idempotency_key, input_json, input_hash,
          policy_status, status, workflow_run_id, created_at, accepted_at
        ) VALUES ($1, $2, $3, 'human', $4, 'api.workflow', $5, $6,
          $7::jsonb, $8, 'allowed', 'queued', $9, NOW(), NOW())`,
        [
          commandId,
          actor.contractorId,
          firstCapability,
          actor.actorId,
          correlationId,
          `workflow:${idempotencyKey}`,
          JSON.stringify(commandInput),
          commandHash,
          runId,
        ]
      );

      for (const step of definition.steps) {
        const capability = capabilities.get(step.capability);
        if (!capability) throw new Error('WORKFLOW_CAPABILITY_NOT_ENABLED');
        await client.query(
          `INSERT INTO workflow_steps (
            id, contractor_id, workflow_run_id, step_key, capability_id,
            status, input_json, input_hash, attempt_count, max_attempts,
            available_at, depends_on_keys, condition_json, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, 'queued', $6::jsonb, $7, 0, $8,
            NOW(), $9::text[], $10::jsonb, NOW(), NOW()
          )`,
          [
            `step:${runId}:${step.key}`,
            actor.contractorId,
            runId,
            step.key,
            step.capability,
            JSON.stringify(step.input),
            hash(step.input),
            Math.max(1, Math.min(10, capability.max_attempts)),
            step.dependsOn,
            step.when ? JSON.stringify(step.when) : null,
          ]
        );
      }
      await client.query('COMMIT');
      return res.status(202).json({
        run: { id: runId, status: 'queued', workflowId: row.id, correlationId },
        idempotentReplay: false,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      return sendRouteError(res, error);
    } finally {
      client.release();
    }
  });

  app.get('/api/orchestration/runs', authenticate, async (req, res) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    const pool = getPostgresPool();
    if (!pool) return res.status(503).json({ error: 'PostgreSQL is unavailable.' });
    try {
      const result = await pool.query(
        `SELECT r.id, r.definition_id, r.definition_version, r.status,
          r.trigger_type, r.correlation_id, r.created_at, r.updated_at,
          d.workflow_key, d.name AS workflow_name
         FROM workflow_runs r
         JOIN workflow_definitions d
           ON d.id = r.definition_id AND d.contractor_id = r.contractor_id
         WHERE r.contractor_id = $1
         ORDER BY r.created_at DESC
         LIMIT 100`,
        [actor.contractorId]
      );
      return res.json({ runs: result.rows });
    } catch {
      return res.status(503).json({ error: 'Workflow runs are unavailable.' });
    }
  });

  app.get('/api/orchestration/runs/:runId', authenticate, async (req, res) => {
    const actor = requireActor(req, res);
    if (!actor) return;
    const pool = getPostgresPool();
    if (!pool) return res.status(503).json({ error: 'PostgreSQL is unavailable.' });
    try {
      const run = await pool.query(
        `SELECT r.id, r.status, r.trigger_type, r.correlation_id, r.input_json,
          r.created_at, r.started_at, r.completed_at, r.failed_at,
          d.workflow_key, d.name AS workflow_name
         FROM workflow_runs r
         JOIN workflow_definitions d
           ON d.id = r.definition_id AND d.contractor_id = r.contractor_id
         WHERE r.id = $1 AND r.contractor_id = $2`,
        [req.params.runId, actor.contractorId]
      );
      if (!run.rows[0]) return res.status(404).json({ error: 'Workflow run not found.' });
      const [steps, receipts] = await Promise.all([
        pool.query(
          `SELECT id, step_key, capability_id, status, input_json, output_json,
            attempt_count, available_at, started_at, completed_at, failed_at,
            error_code, safe_error_message, updated_at
           FROM workflow_steps
           WHERE contractor_id = $1 AND workflow_run_id = $2
           ORDER BY created_at, step_key`,
          [actor.contractorId, req.params.runId]
        ),
        pool.query(
          `SELECT id, workflow_step_id, attempt, capability_id, status,
            input_hash, output_hash, evidence_json, started_at, finished_at, duration_ms
           FROM execution_receipts
           WHERE contractor_id = $1 AND workflow_run_id = $2
           ORDER BY created_at, attempt`,
          [actor.contractorId, req.params.runId]
        ),
      ]);
      return res.json({ run: run.rows[0], steps: steps.rows, receipts: receipts.rows });
    } catch {
      return res.status(503).json({ error: 'Workflow detail is unavailable.' });
    }
  });
}
