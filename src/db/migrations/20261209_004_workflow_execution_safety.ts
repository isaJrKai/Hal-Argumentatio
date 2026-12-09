import type { SqlMigration } from './20261209_001_orchestration_core';

export const workflowExecutionSafetyMigration: SqlMigration = {
  id: '20261209_004_workflow_execution_safety',
  description: 'Add workflow dependencies, conditions, idempotency declarations and explicit reconciliation states.',
  sql: `
    ALTER TABLE capability_definitions
      ADD COLUMN IF NOT EXISTS idempotent BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE capability_definitions
      ADD COLUMN IF NOT EXISTS frozen BOOLEAN NOT NULL DEFAULT false;
    UPDATE capability_definitions SET frozen = true WHERE enabled = true;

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

      IF OLD.status = 'active' AND NEW.status NOT IN ('active', 'retired') THEN
        RAISE EXCEPTION 'active workflow definitions cannot return to draft'
          USING ERRCODE = '55000';
      END IF;
      IF OLD.status = 'retired' AND NEW.status <> 'retired' THEN
        RAISE EXCEPTION 'retired workflow definitions cannot be reactivated'
          USING ERRCODE = '55000';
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

    CREATE OR REPLACE FUNCTION prevent_enabled_capability_mutation()
    RETURNS trigger AS $capability_definition$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF OLD.frozen THEN
          RAISE EXCEPTION 'enabled capability definitions are immutable; create a new version'
            USING ERRCODE = '55000';
        END IF;
        RETURN OLD;
      END IF;

      IF OLD.frozen AND (
        NOT NEW.frozen OR
        NEW.contractor_id IS DISTINCT FROM OLD.contractor_id OR
        NEW.capability_id IS DISTINCT FROM OLD.capability_id OR
        NEW.version IS DISTINCT FROM OLD.version OR
        NEW.name IS DISTINCT FROM OLD.name OR
        NEW.description IS DISTINCT FROM OLD.description OR
        NEW.risk_level IS DISTINCT FROM OLD.risk_level OR
        NEW.requires_approval IS DISTINCT FROM OLD.requires_approval OR
        NEW.handler_name IS DISTINCT FROM OLD.handler_name OR
        NEW.input_schema_json IS DISTINCT FROM OLD.input_schema_json OR
        NEW.output_schema_json IS DISTINCT FROM OLD.output_schema_json OR
        NEW.timeout_seconds IS DISTINCT FROM OLD.timeout_seconds OR
        NEW.max_attempts IS DISTINCT FROM OLD.max_attempts OR
        NEW.idempotent IS DISTINCT FROM OLD.idempotent
      ) THEN
        RAISE EXCEPTION 'frozen capability definitions are immutable; create a new version'
          USING ERRCODE = '55000';
      END IF;

      IF NEW.enabled THEN
        NEW.frozen := true;
      END IF;

      IF false THEN
        NEW.created_at IS DISTINCT FROM OLD.created_at
      ) THEN
        RAISE EXCEPTION 'capability definition timestamps cannot be changed'
          USING ERRCODE = '55000';
      END IF;
      RETURN NEW;
    END;
    $capability_definition$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS capability_definitions_immutable
      ON capability_definitions;
    CREATE TRIGGER capability_definitions_immutable
      BEFORE UPDATE OR DELETE ON capability_definitions
      FOR EACH ROW EXECUTE FUNCTION prevent_enabled_capability_mutation();

  `,
};
