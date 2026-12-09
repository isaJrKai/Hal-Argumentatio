import type { SqlMigration } from './20261209_001_orchestration_core';

export const safeCapabilityRegistryMigration: SqlMigration = {
  id: '20261210_005_seed_safe_capabilities',
  description: 'Register the first audited, tenant-scoped orchestration handlers; keep all external-effect capabilities disabled.',
  sql: `
    INSERT INTO capability_definitions (
      id, contractor_id, capability_id, version, name, description,
      risk_level, requires_approval, handler_name,
      input_schema_json, output_schema_json, timeout_seconds,
      max_attempts, enabled, idempotent, frozen
    )
    SELECT
      'hal_global_workspace_context_read_v1',
      NULL,
      'workspace.context.read',
      1,
      'Read workspace context',
      'Read a minimal authenticated workspace summary without exposing credentials or contact data.',
      'low',
      false,
      'workspace_context_read',
      '{}'::jsonb,
      '{"type":"object"}'::jsonb,
      15,
      1,
      true,
      true,
      true
    WHERE NOT EXISTS (
      SELECT 1 FROM capability_definitions
      WHERE contractor_id IS NULL AND capability_id = 'workspace.context.read' AND version = 1
    );

    INSERT INTO capability_definitions (
      id, contractor_id, capability_id, version, name, description,
      risk_level, requires_approval, handler_name,
      input_schema_json, output_schema_json, timeout_seconds,
      max_attempts, enabled, idempotent, frozen
    )
    SELECT
      'hal_global_task_create_v1',
      NULL,
      'task.create',
      1,
      'Create internal work task',
      'Create one tenant-owned internal task and append its work event; does not contact an external recipient.',
      'normal',
      false,
      'task_create',
      '{"type":"object","required":["title","taskType"]}'::jsonb,
      '{"type":"object","required":["taskId","status"]}'::jsonb,
      30,
      1,
      true,
      true,
      true
    WHERE NOT EXISTS (
      SELECT 1 FROM capability_definitions
      WHERE contractor_id IS NULL AND capability_id = 'task.create' AND version = 1
    );
  `,
};
