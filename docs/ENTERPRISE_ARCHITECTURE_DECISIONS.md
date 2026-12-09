# Enterprise orchestration architecture decisions

## ADR-001 — Modular monolith with independent processes

**Decision:** Keep one deployable codebase. Run the web process and durable worker process independently from separate entrypoints.

**Reason:** HAL's current domains share identity, database transactions, audit and provider infrastructure. Introducing microservices, Redis, Kafka or Temporal before the boundaries and workload are proven would add operational failure modes rather than solve the root coupling.

**Consequences:** Domain modules depend on explicit application services and repositories. The worker process shares the application code and database but does not depend on a browser request. A process-local scheduler is not the system of record for job ownership.

## ADR-002 — PostgreSQL is authoritative in production

**Decision:** PostgreSQL is the sole production system of record. The JSON store may be used for explicit local demo mode, a one-way importer or test fixtures only.

**Migration rule:** Do not remove existing JSON paths before every active consumer has been inventoried, a tenant-scoped importer and import journal exist, source hashes/outcomes are recorded, counts and key fields reconcile, orphan reports pass and rollback is rehearsed. No production dual-write is introduced.

**Safety rule:** Production must fail closed when explicitly configured to use legacy JSON. This guard is enabled only at the completed persistence cutover, not prematurely while current production routes still depend on the singleton.

## ADR-003 — Five authoritative execution primitives

- **Command:** immutable request to perform a typed capability, with actor, tenant, idempotency key, input and policy decision.
- **Workflow run:** version-pinned orchestration of dependent steps, retries, cancellation and final outcome.
- **Work task:** human or machine assignment with state, priority, ownership and due time.
- **Domain event:** immutable factual record of a completed or observed business transition.
- **Message/notification:** internal communication of those facts to the right participants.

Existing `work_tasks` and `work_events` remain compatible during migration. The common kernel must not create a second competing task ledger.

## ADR-004 — Typed capabilities and payload-bound approvals

Approval policy uses stable capability IDs, actor type/role, workspace, resource, typed context and risk. Text heuristics may warn but cannot grant or deny the final policy decision by themselves.

Approval records include the exact canonical input hash, policy/version, requester, approver, expiry and decision reason. At execution time the system recomputes the input hash. A mismatch, expired approval or insufficient approver role blocks execution.

Default controls: read/context and drafting are allowed; internal task creation is allowed with audit; first outbound email and bulk email require approval; SMS and WhatsApp require approval; publishing, spend, refunds, deletion and contract signing require role-appropriate human approval. Model output never acts as approval.

## ADR-005 — Fenced leases for all executable work

A claim increments an attempt and sets lease owner, random lease token and expiry in one PostgreSQL transaction using `FOR UPDATE SKIP LOCKED`. Heartbeats and completion compare workspace, entity, status, owner, token and attempt. Reapers expire leases; they do not silently repeat an ambiguous external side effect.

The existing Hermes attempt fencing remains a compatibility source until migrated into the common lease repository. No executor may be marked successful because a model/tool call returned without an explicit, structured outcome.

## ADR-006 — Internal and external communications are separate domains

Internal messages are never inserted into a customer-facing conversation. External communications always pass through consent, policy, optional approval, immutable content, a durable outbox and a registered provider adapter. Provider webhooks are authenticated and tenant-bound.

A common external message model records channel, direction, content-version reference, lead/contact, consent decision, approval decision, provider reference and delivery state. WhatsApp outbound remains disabled until a real Meta adapter, sender ownership checks, approved-template handling, signed status callbacks and two-workspace isolation tests exist.

## ADR-007 — Delivery and execution truth

The system distinguishes: draft, awaiting approval, approved, scheduled, queued, running/processing, provider submitted, delivered, suppressed, failed, cancelled and needs reconciliation. The exact status vocabulary may differ by aggregate, but one status must never imply an effect that has not been verified.

Ambiguous provider submission does not retry automatically. A persistence failure after provider acceptance leaves a reconciliation task/receipt, not a blind resend.

## ADR-008 — Durable internal inbox and live refresh

Threads, participants, messages, mentions, notifications and escalations are tenant-owned PostgreSQL records. Entity threads are unique per workspace/entity. Notification insertion is transactional with the source event and deduplicated by recipient and deduplication key. Read state is per user.

SSE carries notifications after a cursor; reconnect always queries durable records. External email/SMS notifications use their own notification outbox and worker, never a synchronous provider call inside the domain transaction.

## ADR-009 — Schema integrity through staged constraints

Every tenant-owned table includes a workspace/contractor ownership key and query index. Entity foreign keys include the tenant key where it prevents cross-tenant references. Before adding a constraint: generate orphan reports, repair or quarantine records with an audit record, add the FK as `NOT VALID`, then validate it.

Migrations are immutable, checksummed and journaled. Application startup does not silently rewrite arbitrary schema after a failed migration.

## ADR-010 — Evidence-backed capabilities and operations

Capability health reports implementation, configuration, current health, last verification time and evidence separately. Provider credentials are never exposed in health endpoints. Queue age, heartbeat age, dead letters, approvals, ambiguous communications, lease expirations and database readiness are observable.

Liveness means the process can respond. Readiness means required database/migration dependencies are usable. A green health route does not prove provider delivery or business outcome.

## ADR-011 — One package manager

Bun is the sole dependency manager and script runner for this repository. `bun.lock` is retained. Competing lockfiles and npm/yarn/pnpm install steps are removed. CI pins Bun and installs with `bun install --frozen-lockfile`. Ephemeral browser tooling is invoked through a pinned Bun executable, never by silently generating a second dependency lockfile.

## ADR-012 — Incremental user experience

The product's primary workflow is Inbox, Work, Leads, Campaigns, Clients, Intelligence, Automations, Connected Apps, Operations and Settings. Existing specialist panels remain reachable while route/import dependencies are mapped. A new screen must surface persisted data and real actions; no fake due-today queues, simulated delivery claims or decorative telemetry are accepted.
