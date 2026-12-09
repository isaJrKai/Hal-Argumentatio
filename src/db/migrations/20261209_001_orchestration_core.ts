export interface SqlMigration {
  id: string;
  description: string;
  sql: string;
}

export const orchestrationCoreMigration: SqlMigration = {
  id: '20261209_001_orchestration_core',
  description: 'Add versioned capability, command, workflow, approval and execution receipt records.',
  sql: `
    CREATE TABLE IF NOT EXISTS capability_definitions (
      id TEXT PRIMARY KEY,
      contractor_id TEXT,
      capability_id TEXT NOT NULL,
      version INTEGER NOT NULL CHECK (version > 0),
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'normal', 'high', 'critical')),
      requires_approval BOOLEAN NOT NULL DEFAULT false,
      handler_name TEXT NOT NULL,
      input_schema_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      output_schema_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      timeout_seconds INTEGER NOT NULL DEFAULT 60 CHECK (timeout_seconds BETWEEN 1 AND 86400),
      max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 20),
      enabled BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, capability_id, version)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS capability_definitions_global_version_idx
      ON capability_definitions (capability_id, version)
      WHERE contractor_id IS NULL;
    CREATE INDEX IF NOT EXISTS capability_definitions_tenant_enabled_idx
      ON capability_definitions (contractor_id, enabled, capability_id);

    CREATE TABLE IF NOT EXISTS workflow_definitions (
      id TEXT PRIMARY KEY,
      contractor_id TEXT,
      workflow_key TEXT NOT NULL,
      version INTEGER NOT NULL CHECK (version > 0),
      name TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'active', 'retired')),
      definition_json JSONB NOT NULL,
      definition_hash TEXT NOT NULL,
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      activated_at TIMESTAMPTZ,
      UNIQUE (contractor_id, workflow_key, version)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS workflow_definitions_global_version_idx
      ON workflow_definitions (workflow_key, version)
      WHERE contractor_id IS NULL;
    CREATE INDEX IF NOT EXISTS workflow_definitions_tenant_status_idx
      ON workflow_definitions (contractor_id, status, workflow_key);

    CREATE TABLE IF NOT EXISTS workflow_runs (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      definition_id TEXT NOT NULL,
      definition_version INTEGER NOT NULL CHECK (definition_version > 0),
      trigger_type TEXT NOT NULL,
      trigger_id TEXT,
      correlation_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled')),
      input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      current_step_key TEXT,
      started_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      failed_at TIMESTAMPTZ,
      cancelled_at TIMESTAMPTZ,
      error_code TEXT,
      safe_error_message TEXT,
      created_by_type TEXT NOT NULL CHECK (created_by_type IN ('human', 'agent', 'system', 'integration')),
      created_by_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, idempotency_key)
    );

    CREATE INDEX IF NOT EXISTS workflow_runs_tenant_status_created_idx
      ON workflow_runs (contractor_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS workflow_runs_correlation_idx
      ON workflow_runs (contractor_id, correlation_id);

    CREATE TABLE IF NOT EXISTS workflow_steps (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      workflow_run_id TEXT NOT NULL,
      step_key TEXT NOT NULL,
      capability_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('pending', 'queued', 'running', 'awaiting_approval', 'completed', 'failed', 'skipped', 'cancelled')),
      input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      input_hash TEXT NOT NULL,
      output_json JSONB,
      attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
      max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 20),
      available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      lease_owner TEXT,
      lease_token TEXT,
      lease_expires_at TIMESTAMPTZ,
      started_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      failed_at TIMESTAMPTZ,
      error_class TEXT,
      error_code TEXT,
      safe_error_message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, workflow_run_id, step_key),
      CHECK (
        (status = 'running' AND lease_owner IS NOT NULL AND lease_token IS NOT NULL AND lease_expires_at IS NOT NULL)
        OR status <> 'running'
      )
    );

    CREATE INDEX IF NOT EXISTS workflow_steps_due_idx
      ON workflow_steps (status, available_at, created_at)
      WHERE status IN ('queued', 'pending');
    CREATE INDEX IF NOT EXISTS workflow_steps_tenant_run_idx
      ON workflow_steps (contractor_id, workflow_run_id);
    CREATE INDEX IF NOT EXISTS workflow_steps_expired_lease_idx
      ON workflow_steps (lease_expires_at)
      WHERE status = 'running';

    CREATE TABLE IF NOT EXISTS commands (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      capability_id TEXT NOT NULL,
      requested_by_type TEXT NOT NULL CHECK (requested_by_type IN ('human', 'agent', 'system', 'integration')),
      requested_by_id TEXT,
      source TEXT NOT NULL,
      correlation_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      input_json JSONB NOT NULL,
      input_hash TEXT NOT NULL,
      policy_status TEXT NOT NULL
        CHECK (policy_status IN ('allowed', 'require_approval', 'denied')),
      status TEXT NOT NULL DEFAULT 'accepted'
        CHECK (status IN ('accepted', 'awaiting_approval', 'queued', 'running', 'completed', 'failed', 'rejected', 'cancelled')),
      workflow_run_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      accepted_at TIMESTAMPTZ,
      rejected_at TIMESTAMPTZ,
      UNIQUE (contractor_id, idempotency_key)
    );

    CREATE INDEX IF NOT EXISTS commands_tenant_created_idx
      ON commands (contractor_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS commands_tenant_status_idx
      ON commands (contractor_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      command_id TEXT NOT NULL,
      workflow_step_id TEXT,
      policy_id TEXT NOT NULL,
      policy_version INTEGER NOT NULL DEFAULT 1 CHECK (policy_version > 0),
      payload_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'expired', 'cancelled')),
      requested_by TEXT NOT NULL,
      decided_by TEXT,
      decision_reason TEXT,
      expires_at TIMESTAMPTZ NOT NULL,
      requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      decided_at TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS approvals_tenant_status_expiry_idx
      ON approvals (contractor_id, status, expires_at);
    CREATE INDEX IF NOT EXISTS approvals_command_idx
      ON approvals (contractor_id, command_id);

    CREATE TABLE IF NOT EXISTS execution_receipts (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      workflow_run_id TEXT NOT NULL,
      workflow_step_id TEXT NOT NULL,
      attempt INTEGER NOT NULL CHECK (attempt > 0),
      executor_type TEXT NOT NULL CHECK (executor_type IN ('human', 'agent', 'system', 'integration')),
      executor_id TEXT,
      capability_id TEXT NOT NULL,
      status TEXT NOT NULL
        CHECK (status IN ('completed', 'failed', 'blocked', 'cancelled', 'needs_reconciliation')),
      input_hash TEXT NOT NULL,
      output_hash TEXT,
      provider_reference TEXT,
      evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      started_at TIMESTAMPTZ NOT NULL,
      finished_at TIMESTAMPTZ NOT NULL,
      duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, workflow_step_id, attempt)
    );

    CREATE INDEX IF NOT EXISTS execution_receipts_tenant_run_idx
      ON execution_receipts (contractor_id, workflow_run_id, created_at);
    CREATE INDEX IF NOT EXISTS execution_receipts_provider_reference_idx
      ON execution_receipts (provider_reference)
      WHERE provider_reference IS NOT NULL;
  `,
};
