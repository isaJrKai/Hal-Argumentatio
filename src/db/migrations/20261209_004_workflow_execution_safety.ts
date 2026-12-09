import type { SqlMigration } from './20261209_001_orchestration_core';

export const workflowExecutionSafetyMigration: SqlMigration = {
  id: '20261209_004_workflow_execution_safety',
  description: 'Add workflow dependencies, conditions, idempotency declarations and explicit reconciliation states.',
  sql: `
    ALTER TABLE capability_definitions
      ADD COLUMN IF NOT EXISTS idempotent BOOLEAN NOT NULL DEFAULT false;

    ALTER TABLE workflow_steps
      ADD COLUMN IF NOT EXISTS depends_on_keys TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
    ALTER TABLE workflow_steps
      ADD COLUMN IF NOT EXISTS condition_json JSONB;

    ALTER TABLE workflow_steps
      DROP CONSTRAINT IF EXISTS workflow_steps_status_check;
    ALTER TABLE workflow_steps
      ADD CONSTRAINT workflow_steps_status_check
      CHECK (status IN (
        'pending', 'queued', 'running', 'awaiting_approval',
        'completed', 'failed', 'skipped', 'cancelled', 'needs_reconciliation'
      ));

    ALTER TABLE workflow_runs
      DROP CONSTRAINT IF EXISTS workflow_runs_status_check;
    ALTER TABLE workflow_runs
      ADD CONSTRAINT workflow_runs_status_check
      CHECK (status IN (
        'queued', 'running', 'awaiting_approval', 'completed',
        'failed', 'cancelled', 'needs_reconciliation'
      ));

    ALTER TABLE commands
      DROP CONSTRAINT IF EXISTS commands_status_check;
    ALTER TABLE commands
      ADD CONSTRAINT commands_status_check
      CHECK (status IN (
        'accepted', 'awaiting_approval', 'queued', 'running',
        'completed', 'failed', 'rejected', 'cancelled', 'needs_reconciliation'
      ));

    ALTER TABLE execution_receipts
      DROP CONSTRAINT IF EXISTS execution_receipts_status_check;
    ALTER TABLE execution_receipts
      ADD CONSTRAINT execution_receipts_status_check
      CHECK (status IN (
        'completed', 'failed', 'blocked', 'cancelled',
        'skipped', 'needs_reconciliation'
      ));

    CREATE INDEX IF NOT EXISTS workflow_steps_tenant_dependency_idx
      ON workflow_steps (contractor_id, workflow_run_id, step_key, status);
    CREATE INDEX IF NOT EXISTS workflow_steps_reconciliation_idx
      ON workflow_steps (contractor_id, status, updated_at DESC)
      WHERE status = 'needs_reconciliation';

    CREATE OR REPLACE FUNCTION prevent_active_workflow_definition_mutation()
    RETURNS trigger AS $workflow_definition$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF OLD.status IN ('active', 'retired') THEN
          RAISE EXCEPTION 'active workflow definitions are immutable; create a new version'
            USING ERRCODE = '55000';
        END IF;
        RETURN OLD;
      END IF;

      IF OLD.status IN ('active', 'retired') AND (
        NEW.contractor_id IS DISTINCT FROM OLD.contractor_id OR
        NEW.workflow_key IS DISTINCT FROM OLD.workflow_key OR
        NEW.version IS DISTINCT FROM OLD.version OR
        NEW.name IS DISTINCT FROM OLD.name OR
        NEW.description IS DISTINCT FROM OLD.description OR
        NEW.definition_json IS DISTINCT FROM OLD.definition_json OR
        NEW.definition_hash IS DISTINCT FROM OLD.definition_hash
      ) THEN
        RAISE EXCEPTION 'active workflow definitions are immutable; create a new version'
          USING ERRCODE = '55000';
      END IF;
      RETURN NEW;
    END;
    $workflow_definition$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS workflow_definitions_immutable
      ON workflow_definitions;
    CREATE TRIGGER workflow_definitions_immutable
      BEFORE UPDATE OR DELETE ON workflow_definitions
      FOR EACH ROW EXECUTE FUNCTION prevent_active_workflow_definition_mutation();
  `,
};
