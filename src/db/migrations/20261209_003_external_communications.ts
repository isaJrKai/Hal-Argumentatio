import type { SqlMigration } from './20261209_001_orchestration_core';

export const externalCommunicationsMigration: SqlMigration = {
  id: '20261209_003_external_communications',
  description: 'Add immutable external message content, conversation timelines and policy decision records.',
  sql: `
    CREATE TABLE IF NOT EXISTS external_conversations (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      lead_id TEXT,
      channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
      provider TEXT NOT NULL,
      provider_conversation_reference TEXT,
      status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'closed', 'archived')),
      subject_encrypted TEXT,
      last_message_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS external_conversations_tenant_lead_idx
      ON external_conversations (contractor_id, lead_id, channel, updated_at DESC);
    CREATE INDEX IF NOT EXISTS external_conversations_tenant_status_idx
      ON external_conversations (contractor_id, status, updated_at DESC);

    CREATE TABLE IF NOT EXISTS external_conversation_participants (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      participant_type TEXT NOT NULL
        CHECK (participant_type IN ('workspace', 'contact', 'provider')),
      participant_role TEXT NOT NULL
        CHECK (participant_role IN ('sender', 'recipient', 'cc', 'bcc')),
      address_hash TEXT NOT NULL,
      address_encrypted TEXT NOT NULL,
      display_name TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, conversation_id, participant_type, participant_role, address_hash)
    );

    CREATE INDEX IF NOT EXISTS external_conversation_participants_timeline_idx
      ON external_conversation_participants (contractor_id, conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS external_messages (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      lead_id TEXT,
      direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
      channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
      provider TEXT NOT NULL,
      provider_message_reference TEXT,
      content_version_id TEXT,
      outbox_id TEXT,
      consent_record_id TEXT,
      policy_decision_id TEXT,
      approval_id TEXT,
      status TEXT NOT NULL
        CHECK (status IN (
          'draft', 'awaiting_approval', 'approved', 'scheduled', 'queued',
          'processing', 'submitted', 'sent', 'delivered', 'delayed',
          'bounced', 'complained', 'opened', 'clicked', 'suppressed',
          'failed', 'cancelled', 'requires_reconciliation'
        )),
      correlation_id TEXT NOT NULL,
      created_by_type TEXT NOT NULL
        CHECK (created_by_type IN ('human', 'agent', 'system', 'integration')),
      created_by_id TEXT,
      submitted_at TIMESTAMPTZ,
      delivered_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS external_messages_conversation_timeline_idx
      ON external_messages (contractor_id, conversation_id, created_at, id);
    CREATE INDEX IF NOT EXISTS external_messages_tenant_lead_idx
      ON external_messages (contractor_id, lead_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS external_messages_provider_reference_idx
      ON external_messages (provider, provider_message_reference)
      WHERE provider_message_reference IS NOT NULL;

    CREATE TABLE IF NOT EXISTS external_message_content_versions (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      message_id TEXT NOT NULL,
      version INTEGER NOT NULL CHECK (version > 0),
      subject_encrypted TEXT,
      body_encrypted TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      template_reference TEXT,
      created_by_type TEXT NOT NULL
        CHECK (created_by_type IN ('human', 'agent', 'system', 'integration')),
      created_by_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, message_id, version)
    );

    CREATE INDEX IF NOT EXISTS external_message_content_versions_lookup_idx
      ON external_message_content_versions (contractor_id, message_id, version DESC);

    CREATE OR REPLACE FUNCTION prevent_external_message_content_mutation()
    RETURNS trigger AS $external_content$
    BEGIN
      RAISE EXCEPTION 'external_message_content_versions is append-only'
        USING ERRCODE = '55000';
      RETURN OLD;
    END;
    $external_content$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS external_message_content_no_mutation
      ON external_message_content_versions;
    CREATE TRIGGER external_message_content_no_mutation
      BEFORE UPDATE OR DELETE ON external_message_content_versions
      FOR EACH ROW EXECUTE FUNCTION prevent_external_message_content_mutation();

    DROP TRIGGER IF EXISTS external_message_content_no_truncate
      ON external_message_content_versions;
    CREATE TRIGGER external_message_content_no_truncate
      BEFORE TRUNCATE ON external_message_content_versions
      FOR EACH STATEMENT EXECUTE FUNCTION prevent_external_message_content_mutation();

    CREATE TABLE IF NOT EXISTS communication_policy_decisions (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      command_id TEXT,
      capability_id TEXT NOT NULL,
      resource_type TEXT,
      resource_id TEXT,
      decision TEXT NOT NULL CHECK (decision IN ('allow', 'require_approval', 'deny')),
      policy_id TEXT NOT NULL,
      policy_version INTEGER NOT NULL CHECK (policy_version > 0),
      payload_hash TEXT NOT NULL,
      reason_code TEXT NOT NULL,
      reason_encrypted TEXT NOT NULL,
      actor_type TEXT NOT NULL
        CHECK (actor_type IN ('human', 'agent', 'system', 'integration')),
      actor_id TEXT,
      context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS communication_policy_decisions_tenant_resource_idx
      ON communication_policy_decisions (contractor_id, resource_type, resource_id, decided_at DESC);
    CREATE INDEX IF NOT EXISTS communication_policy_decisions_command_idx
      ON communication_policy_decisions (contractor_id, command_id, decided_at DESC);
  `,
};
