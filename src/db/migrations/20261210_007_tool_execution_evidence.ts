import type { SqlMigration } from './20261209_001_orchestration_core';

export const toolExecutionEvidenceMigration: SqlMigration = {
  id: '20261210_007_tool_execution_evidence',
  description: 'Add tenant-scoped tool run receipts and encrypted, immutable evidence records.',
  sql: `
    CREATE TABLE IF NOT EXISTS tool_runs (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      tool_id TEXT NOT NULL,
      tool_version INTEGER NOT NULL CHECK (tool_version > 0),
      truth_mode TEXT NOT NULL CHECK (truth_mode IN ('measured','computed','drafted')),
      actor_type TEXT NOT NULL CHECK (actor_type IN ('human','agent','workflow')),
      actor_id TEXT NOT NULL,
      correlation_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      input_hash TEXT NOT NULL CHECK (input_hash ~ '^[a-f0-9]{64}$'),
      cache_key_hash TEXT NOT NULL CHECK (cache_key_hash ~ '^[a-f0-9]{64}$'),
      status TEXT NOT NULL CHECK (status IN (
        'running','succeeded','awaiting_approval','unavailable','invalid_input',
        'denied','timeout','budget_exceeded','failed'
      )),
      output_json JSONB,
      evidence_ids TEXT[] NOT NULL DEFAULT '{}',
      provider_statuses JSONB NOT NULL DEFAULT '{}'::jsonb,
      cost_units NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (cost_units >= 0),
      started_at TIMESTAMPTZ NOT NULL,
      finished_at TIMESTAMPTZ,
      duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
      error_class TEXT,
      error_code TEXT,
      CONSTRAINT tool_runs_workspace_idempotency_unique UNIQUE (workspace_id, idempotency_key),
      CONSTRAINT tool_runs_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT tool_runs_terminal_state_check CHECK (
        (status = 'running' AND finished_at IS NULL) OR
        (status <> 'running' AND finished_at IS NOT NULL)
      ),
      CONSTRAINT tool_runs_provider_status_object_check CHECK (jsonb_typeof(provider_statuses) = 'object')
    );

    CREATE TABLE IF NOT EXISTS tool_evidence (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      tool_run_id TEXT NOT NULL,
      source TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      request_hash TEXT NOT NULL CHECK (request_hash ~ '^[a-f0-9]{64}$'),
      response_status INTEGER,
      response_hash TEXT NOT NULL CHECK (response_hash ~ '^[a-f0-9]{64}$'),
      response_body_encrypted TEXT NOT NULL,
      observed_at TIMESTAMPTZ NOT NULL,
      ttl_seconds INTEGER NOT NULL CHECK (ttl_seconds >= 0),
      confidence NUMERIC(5,4) CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
      CONSTRAINT tool_evidence_run_workspace_fk
        FOREIGN KEY (tool_run_id, workspace_id)
        REFERENCES tool_runs (id, workspace_id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS tool_runs_workspace_tool_started_idx
      ON tool_runs (workspace_id, tool_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS tool_runs_workspace_status_started_idx
      ON tool_runs (workspace_id, status, started_at DESC);
    CREATE INDEX IF NOT EXISTS tool_evidence_workspace_run_observed_idx
      ON tool_evidence (workspace_id, tool_run_id, observed_at);

    CREATE TABLE IF NOT EXISTS tool_budget_buckets (
      workspace_id TEXT NOT NULL,
      period_start DATE NOT NULL,
      daily_limit_units NUMERIC(14,4) NOT NULL CHECK (daily_limit_units >= 0),
      reserved_units NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (reserved_units >= 0),
      consumed_units NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (consumed_units >= 0),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (workspace_id, period_start),
      CONSTRAINT tool_budget_usage_limit_check CHECK (reserved_units + consumed_units <= daily_limit_units)
    );

    CREATE TABLE IF NOT EXISTS tool_budget_reservations (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      tool_id TEXT NOT NULL,
      period_start DATE NOT NULL,
      reserved_units NUMERIC(14,4) NOT NULL CHECK (reserved_units >= 0),
      actual_units NUMERIC(14,4),
      status TEXT NOT NULL CHECK (status IN ('reserved','settled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      settled_at TIMESTAMPTZ,
      CONSTRAINT tool_budget_reservation_bucket_fk
        FOREIGN KEY (workspace_id, period_start)
        REFERENCES tool_budget_buckets (workspace_id, period_start) ON DELETE RESTRICT,
      CONSTRAINT tool_budget_reservation_settlement_check CHECK (
        (status = 'reserved' AND actual_units IS NULL AND settled_at IS NULL)
        OR (status = 'settled' AND actual_units IS NOT NULL AND settled_at IS NOT NULL)
      )
    );
    CREATE INDEX IF NOT EXISTS tool_budget_reservations_workspace_period_idx
      ON tool_budget_reservations (workspace_id, period_start, status);

    CREATE OR REPLACE FUNCTION prevent_tool_budget_reservation_mutation() RETURNS trigger
    LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Tool budget reservation history cannot be deleted.' USING ERRCODE = '55000';
      END IF;
      IF OLD.status = 'settled' THEN
        RAISE EXCEPTION 'A settled tool budget reservation is immutable.' USING ERRCODE = '55000';
      END IF;
      IF ROW(NEW.id, NEW.workspace_id, NEW.tool_id, NEW.period_start, NEW.reserved_units, NEW.created_at)
        IS DISTINCT FROM
         ROW(OLD.id, OLD.workspace_id, OLD.tool_id, OLD.period_start, OLD.reserved_units, OLD.created_at) THEN
        RAISE EXCEPTION 'Tool budget reservation identity is immutable.' USING ERRCODE = '55000';
      END IF;
      RETURN NEW;
    END;
    $$;
    DROP TRIGGER IF EXISTS tool_budget_reservations_immutable_update ON tool_budget_reservations;
    CREATE TRIGGER tool_budget_reservations_immutable_update
      BEFORE UPDATE ON tool_budget_reservations
      FOR EACH ROW EXECUTE FUNCTION prevent_tool_budget_reservation_mutation();
    DROP TRIGGER IF EXISTS tool_budget_reservations_immutable_delete ON tool_budget_reservations;
    CREATE TRIGGER tool_budget_reservations_immutable_delete
      BEFORE DELETE ON tool_budget_reservations
      FOR EACH ROW EXECUTE FUNCTION prevent_tool_budget_reservation_mutation();

    INSERT INTO capability_definitions (
      id, contractor_id, capability_id, version, name, description,
      risk_level, requires_approval, handler_name,
      input_schema_json, output_schema_json, timeout_seconds,
      max_attempts, enabled, idempotent, frozen
    )
    SELECT
      'hal_global_site_audit_v1',
      NULL,
      'tool.site_audit.run',
      1,
      'Run website technical audit',
      'Measure public page technical metadata, response behaviour and bounded same-origin links with provider evidence.',
      'low',
      false,
      'site_audit',
      '{"type":"object","required":["url"]}'::jsonb,
      '{"type":"object"}'::jsonb,
      30,
      1,
      true,
      true,
      true
    WHERE NOT EXISTS (
      SELECT 1 FROM capability_definitions
      WHERE contractor_id IS NULL AND capability_id = 'tool.site_audit.run' AND version = 1
    );

    CREATE OR REPLACE FUNCTION prevent_tool_evidence_mutation() RETURNS trigger
    LANGUAGE plpgsql AS $$
    BEGIN
      RAISE EXCEPTION 'Tool evidence is append-only and cannot be changed or deleted.'
        USING ERRCODE = '55000';
    END;
    $$;
    DROP TRIGGER IF EXISTS tool_evidence_immutable_update ON tool_evidence;
    CREATE TRIGGER tool_evidence_immutable_update
      BEFORE UPDATE OR DELETE ON tool_evidence
      FOR EACH ROW EXECUTE FUNCTION prevent_tool_evidence_mutation();

    CREATE OR REPLACE FUNCTION prevent_tool_run_mutation() RETURNS trigger
    LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Tool run receipts cannot be deleted.'
          USING ERRCODE = '55000';
      END IF;
      IF OLD.status <> 'running' THEN
        RAISE EXCEPTION 'A finalized tool run receipt is immutable.'
          USING ERRCODE = '55000';
      END IF;
      IF ROW(
        NEW.id, NEW.workspace_id, NEW.tool_id, NEW.tool_version, NEW.truth_mode,
        NEW.actor_type, NEW.actor_id, NEW.correlation_id, NEW.idempotency_key,
        NEW.input_hash, NEW.cache_key_hash, NEW.started_at
      ) IS DISTINCT FROM ROW(
        OLD.id, OLD.workspace_id, OLD.tool_id, OLD.tool_version, OLD.truth_mode,
        OLD.actor_type, OLD.actor_id, OLD.correlation_id, OLD.idempotency_key,
        OLD.input_hash, OLD.cache_key_hash, OLD.started_at
      ) THEN
        RAISE EXCEPTION 'Tool run identity and input provenance are immutable.'
          USING ERRCODE = '55000';
      END IF;
      RETURN NEW;
    END;
    $$;
    DROP TRIGGER IF EXISTS tool_runs_immutable_update ON tool_runs;
    CREATE TRIGGER tool_runs_immutable_update
      BEFORE UPDATE ON tool_runs
      FOR EACH ROW EXECUTE FUNCTION prevent_tool_run_mutation();
    DROP TRIGGER IF EXISTS tool_runs_immutable_delete ON tool_runs;
    CREATE TRIGGER tool_runs_immutable_delete
      BEFORE DELETE ON tool_runs
      FOR EACH ROW EXECUTE FUNCTION prevent_tool_run_mutation();
  `,
};
