import type { SqlMigration } from './20261209_001_orchestration_core';

export const internalCommunicationsMigration: SqlMigration = {
  id: '20261209_002_internal_communications',
  description: 'Add tenant-scoped internal threads, participants, messages, mentions, notifications and escalations.',
  sql: `
    CREATE TABLE IF NOT EXISTS internal_threads (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      thread_type TEXT NOT NULL
        CHECK (thread_type IN ('entity', 'channel', 'direct', 'incident', 'approval')),
      entity_type TEXT,
      entity_id TEXT,
      title_encrypted TEXT,
      visibility TEXT NOT NULL DEFAULT 'workspace'
        CHECK (visibility IN ('workspace', 'participants', 'restricted')),
      status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'resolved', 'archived')),
      created_by_type TEXT NOT NULL
        CHECK (created_by_type IN ('human', 'agent', 'system', 'integration')),
      created_by_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK (
        (thread_type = 'entity' AND entity_type IS NOT NULL AND entity_id IS NOT NULL)
        OR thread_type <> 'entity'
      )
    );

    CREATE UNIQUE INDEX IF NOT EXISTS internal_threads_entity_unique_idx
      ON internal_threads (contractor_id, entity_type, entity_id)
      WHERE thread_type = 'entity';
    CREATE INDEX IF NOT EXISTS internal_threads_tenant_status_idx
      ON internal_threads (contractor_id, status, updated_at DESC);

    CREATE TABLE IF NOT EXISTS internal_thread_participants (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      principal_type TEXT NOT NULL CHECK (principal_type IN ('contractor', 'staff', 'agent')),
      principal_id TEXT NOT NULL,
      participant_role TEXT NOT NULL DEFAULT 'participant'
        CHECK (participant_role IN ('owner', 'participant', 'observer')),
      last_read_message_id TEXT,
      last_read_at TIMESTAMPTZ,
      muted_until TIMESTAMPTZ,
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, thread_id, principal_type, principal_id)
    );

    CREATE INDEX IF NOT EXISTS internal_thread_participants_principal_idx
      ON internal_thread_participants (contractor_id, principal_type, principal_id);
    CREATE INDEX IF NOT EXISTS internal_thread_participants_thread_idx
      ON internal_thread_participants (contractor_id, thread_id);

    CREATE TABLE IF NOT EXISTS internal_messages (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      author_type TEXT NOT NULL
        CHECK (author_type IN ('human', 'agent', 'system', 'integration')),
      author_id TEXT,
      message_type TEXT NOT NULL DEFAULT 'comment'
        CHECK (message_type IN ('comment', 'status', 'decision', 'alert', 'evidence')),
      body_encrypted TEXT NOT NULL,
      body_format TEXT NOT NULL DEFAULT 'plain'
        CHECK (body_format IN ('plain', 'markdown')),
      reply_to_id TEXT,
      edited_at TIMESTAMPTZ,
      deleted_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS internal_messages_thread_timeline_idx
      ON internal_messages (contractor_id, thread_id, created_at, id);
    CREATE INDEX IF NOT EXISTS internal_messages_author_idx
      ON internal_messages (contractor_id, author_type, author_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS internal_message_revisions (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      message_id TEXT NOT NULL,
      edited_by_type TEXT NOT NULL
        CHECK (edited_by_type IN ('human', 'agent', 'system', 'integration')),
      edited_by_id TEXT,
      previous_body_encrypted TEXT NOT NULL,
      new_body_encrypted TEXT NOT NULL,
      revision_reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS internal_message_revisions_message_idx
      ON internal_message_revisions (contractor_id, message_id, created_at);

    CREATE TABLE IF NOT EXISTS internal_mentions (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      message_id TEXT NOT NULL,
      mentioned_principal_type TEXT NOT NULL
        CHECK (mentioned_principal_type IN ('contractor', 'staff', 'agent')),
      mentioned_principal_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      read_at TIMESTAMPTZ,
      UNIQUE (contractor_id, message_id, mentioned_principal_type, mentioned_principal_id)
    );

    CREATE INDEX IF NOT EXISTS internal_mentions_unread_idx
      ON internal_mentions (contractor_id, mentioned_principal_type, mentioned_principal_id, created_at DESC)
      WHERE read_at IS NULL;

    CREATE TABLE IF NOT EXISTS internal_notifications (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      recipient_type TEXT NOT NULL
        CHECK (recipient_type IN ('contractor', 'staff', 'agent')),
      recipient_id TEXT NOT NULL,
      notification_type TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal'
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
      title_encrypted TEXT NOT NULL,
      body_encrypted TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      thread_id TEXT,
      deduplication_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'delivered', 'read', 'dismissed')),
      available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      delivered_at TIMESTAMPTZ,
      read_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, recipient_type, recipient_id, deduplication_key)
    );

    CREATE INDEX IF NOT EXISTS internal_notifications_inbox_idx
      ON internal_notifications (contractor_id, recipient_type, recipient_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS internal_notifications_delivery_idx
      ON internal_notifications (status, available_at, created_at)
      WHERE status = 'queued';

    CREATE TABLE IF NOT EXISTS internal_escalations (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_id TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('low', 'normal', 'high', 'urgent')),
      reason_encrypted TEXT NOT NULL,
      owner_type TEXT CHECK (owner_type IN ('contractor', 'staff', 'agent')),
      owner_id TEXT,
      status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'acknowledged', 'resolved', 'dismissed')),
      due_at TIMESTAMPTZ,
      acknowledged_at TIMESTAMPTZ,
      resolved_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (contractor_id, source_type, source_id)
    );

    CREATE INDEX IF NOT EXISTS internal_escalations_tenant_status_due_idx
      ON internal_escalations (contractor_id, status, due_at);
    CREATE INDEX IF NOT EXISTS internal_escalations_open_severity_idx
      ON internal_escalations (contractor_id, severity, created_at DESC)
      WHERE status IN ('open', 'acknowledged');

    CREATE TABLE IF NOT EXISTS internal_escalation_events (
      id TEXT PRIMARY KEY,
      contractor_id TEXT NOT NULL,
      escalation_id TEXT NOT NULL,
      event_type TEXT NOT NULL
        CHECK (event_type IN ('created', 'assigned', 'acknowledged', 'due_changed', 'resolved', 'reopened', 'dismissed')),
      actor_type TEXT NOT NULL
        CHECK (actor_type IN ('human', 'agent', 'system', 'integration')),
      actor_id TEXT,
      summary_encrypted TEXT NOT NULL,
      payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS internal_escalation_events_timeline_idx
      ON internal_escalation_events (contractor_id, escalation_id, occurred_at);
  `,
};
