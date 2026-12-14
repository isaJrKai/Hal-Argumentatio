# HAL System Architecture

**Status:** Implementation contract  
**Scope:** Intelligence, application reasoning, integrations, execution, evidence, governance, and learning.

This document defines how HAL's capabilities fit together. It is an architectural contract for incremental implementation, not a claim that every capability described below is already operational.

## 1. Core operating principle

HAL is an intelligent business operating layer over the application. It is not a chatbot that happens to have access to screens.

- **Models reason.** They interpret intent, compare evidence, propose plans, and explain results.
- **The application owns business reality.** Canonical records, relationships, lifecycle state, and permissions live in the application database.
- **Domain services enforce rules.** They validate transitions, deduplicate records, apply policy, and perform bounded operations.
- **Executors perform work.** Workers may execute only registered task types within their authority.
- **Evidence establishes outcomes.** Work History, audit events, provider receipts, and persisted records prove what actually happened.

A model response is not a business event. A tool proposal is not an execution receipt. A saved API key is not proof that an integration works.

## 2. System layers and responsibilities

| Layer | Responsibility | Must not become |
|---|---|---|
| Operator experience | Chat, CRM, maps, campaigns, task queue, settings, reports | A second source of business truth |
| Reasoning | Intent, context selection, planning, critique, synthesis | A database writer with unrestricted access |
| Model providers | Gemini, Anthropic, Nemotron, and specialist model endpoints | The owner of application policy |
| Orchestration | Provider selection, capability discovery, bounded tool loop, task routing | A universal autonomous worker |
| Capability fabric | Registry of allowed actions, input schemas, risk, approval and status | A list of every API that happens to exist |
| Domain services | CRM, territory, website, campaign, communications, project and revenue rules | Duplicated logic inside chat handlers |
| Integrations | Search, maps, email, SMS, advertising, documents and other external systems | Assumed operational merely because a key exists |
| Persistence | Canonical records, credentials, conversations, tasks and evidence | Unscoped or model-authored memory |
| Governance | Tenant identity, permissions, validation, approval and audit | A prompt-only safety mechanism |
| Evaluation | Tests, execution outcomes, calibration and operator feedback | Self-reported model confidence |

The intended request path is:

`Operator \rightarrow Intent \rightarrow Context \rightarrow Plan \rightarrow Capability \rightarrow Policy \rightarrow Domain Service \rightarrow Executor \rightarrow Evidence \rightarrow Application State \rightarrow Explanation`

The sequence must be observable. HAL should be able to explain which records and actions support its conclusion.

## 3. The three kinds of reasoning

### 3.1 Intelligence reasoning

The model interprets the operator's request and the relevant context. It can classify an intent, ask for missing information, propose a plan, compare alternatives, and interpret tool results.

It cannot independently decide that a lead is verified, that a campaign was delivered, that a customer paid, or that a task completed.

### 3.2 Application reasoning

Application reasoning is deterministic and belongs in domain services. Examples include:

- CRM transition validation and deduplication.
- Lead verification and outreach eligibility.
- Work-task lifecycle transitions and approval requirements.
- Website DNS, HTTP and TLS measurement.
- Campaign anomaly calculations over recorded rows.
- Revenue and financial calculations over persisted records.
- Tenant ownership checks and idempotency.

If the same business rule is needed by a UI, chat tool, worker, or API route, it should exist once in a domain service and be called by each surface.

### 3.3 Operational reasoning

Operational reasoning connects a business objective to concrete work:

1. Identify the objective and relevant entities.
2. Build a bounded plan using current application records.
3. Select only capabilities registered as active.
4. Validate the arguments and tenant ownership.
5. Apply risk and approval policy.
6. Queue or execute the allowed work.
7. Verify the result from persisted state or an execution receipt.
8. Record the event and report what happened.

A failed or unavailable capability must be returned as unavailable. The model must not invent a successful result or silently substitute an unrelated action.

## 4. Provider and integration boundaries

HAL has three separate integration surfaces:

1. **Intelligence providers** return reasoning or generated content. Examples include Gemini, Anthropic, and Nemotron.
2. **External business integrations** provide data or perform external work. Examples include Google Places, geocoding, email delivery, SMS, advertising and document services.
3. **Internal application capabilities** invoke authenticated HAL domain services. Examples include reading operational context, searching a territory, importing a prospect, or creating a work task.

These surfaces are not interchangeable. An OpenAI key saved in Settings does not create an OpenAI reasoning adapter. A Google Maps key saved for a tenant does not prove the territory-search adapter consumes that tenant key. Each integration needs an explicit owner, credential source, adapter, consumer, permission scope, timeout, health probe, and evidence of success.

A unified integration catalogue should ultimately record:

- Provider and service identifier.
- Credential type and ownership (platform or tenant).
- Required scopes and configuration.
- Runtime adapter and consuming capabilities.
- Connection state: missing, configured, tested, degraded, expired, or disconnected.
- Last successful probe and safe error information.
- Webhook ownership and disconnect/revocation behavior where applicable.

Secrets remain server-side. The browser receives configuration state, never decrypted credentials.

## 5. Capability fabric

Every model-visible action must have a capability record containing:

- Stable capability ID and description.
- Input schema and output contract.
- Owning domain service.
- Risk class: read-only, draft/write, bounded execution, or approval-gated.
- Tenant and entity authorization rules.
- Approval requirements and permitted executor.
- Operational status: active, degraded, planned, or disabled.
- Audit/evidence requirements.

Only active capabilities are exposed to a provider. The capability registry is the authority; tool declarations alone do not make a feature available.

A model cannot select a tenant ID, actor identity, permission level, or approval result. The authenticated server session supplies tenant identity and actor context.

## 6. Business entities and relationships

The application should preserve one canonical identity for each business entity across the full lifecycle. Relationships should be represented by stable IDs and events, not reconstructed from chat transcripts.

```mermaid
erDiagram
  TENANT ||--o{ LEAD : owns
  TENANT ||--o{ CAMPAIGN : owns
  TENANT ||--o{ WORK_TASK : owns
  TENANT ||--o{ CONVERSATION : owns
  TENANT ||--o{ WORK_EVENT : records
  LEAD ||--o{ LEAD_EVENT : changes
  LEAD ||--o{ WEBSITE_AUDIT : receives
  LEAD ||--o{ OUTREACH_SEQUENCE : may_enter
  LEAD ||--o{ DEAL : may_create
  CAMPAIGN ||--o{ CAMPAIGN_EVENT : produces
  CAMPAIGN }o--o{ LEAD : targets
  DEAL ||--o{ CONTRACT : may_form
  DEAL ||--o{ REVENUE_RECORD : may_realize
  LEAD ||--o{ CLIENT_PROJECT : may_become
  CLIENT_PROJECT ||--o{ WORK_TASK : requires
  WORK_TASK ||--o{ WORK_EVENT : produces
  CONVERSATION }o--o{ LEAD : references
  CONVERSATION }o--o{ CAMPAIGN : references
  CONVERSATION }o--o{ WORK_TASK : references
  PROVIDER ||--o{ EXECUTION_RECEIPT : issues
  WORK_TASK ||--o{ EXECUTION_RECEIPT : fulfilled_by
```

This is the logical relationship model. It is not a command to create duplicate tables where equivalent canonical records already exist. Map each concept to the existing schema first; add a table only when a real persistence requirement is missing.

The lifecycle is:

`Territory → Candidate → Verification → CRM Lead → Qualification → Website Audit → Approved Outreach → Deal → Contract / Project → Verified Revenue → Outcome Evaluation`

Not every business follows every stage. Transitions are explicit, and missing evidence must remain missing rather than being inferred.

## 7. Context and memory

HAL should assemble context from authoritative sources in this order:

1. Current authenticated tenant and operator permissions.
2. Canonical application records relevant to the request.
3. Recent domain events and Work History.
4. Active tasks, approvals, and execution receipts.
5. Relevant conversation history.
6. External evidence with its source and retrieval time.

Context is bounded to the task. It should include record identifiers, current state, source, and freshness. The model must distinguish facts, observations, inferences, hypotheses, and recommendations.

Conversation history is useful context but is not the authoritative business database. A remembered statement cannot override a record, tenant boundary, or later verified event.

## 8. Work orchestration and execution

A mission is an objective; a plan is its ordered reasoning; a work task is an actionable unit; a worker is an executor with bounded authority; a receipt proves an execution attempt.

The durable execution path is:

`Objective → Plan → Work Tasks → Capability Check → Approval Gate → Atomic Claim → Execution → Validation → Receipt → Business State Transition → Work History`

Task states are explicit: queued, running, awaiting approval, completed, failed, or cancelled. Workers must not mark their own work complete through ordinary user-facing status updates. Completion requires the registered executor path and a persisted result.

Retries must be bounded and idempotent where possible. A timeout must not be reported as success. Expired leases, partial failure, and permanent failure must be visible for operator review.

Hermes remains a specialist executor for its registered task types. Gemini and Nemotron are model providers, not general-purpose executors, unless and until a separate worker contract, task claim protocol, and receipt path are implemented and tested.

## 9. Governance and safety invariants

These rules apply across chat, API routes, UI, MCP, and workers:

- Tenant identity always comes from authenticated server context, never from model arguments.
- Every database read and write is scoped to the owning tenant.
- Entity links are checked against the same tenant before a task is created or executed.
- PII is encrypted at rest and never returned in connector credential responses.
- Candidate discovery does not equal verification.
- Importing a prospect does not grant permission to contact it.
- External communications, publishing, spending, contracts, transfers, and destructive actions require their own explicit approval and execution evidence.
- A capability that is unavailable or degraded is not advertised as active.
- The application database and verified receipts are authoritative; model text is not.
- Audit and Work History events are appended with actor, tenant, source module, correlation ID, entity ID, and outcome.

Finance capabilities must remain read-only unless a separately approved product decision establishes a stronger authority boundary. Simulation is not enabled until its data and model assumptions are measured and validated.

## 10. Feedback and learning

The learning loop should compare proposed outcomes with actual outcomes:

`Observation → Hypothesis → Action → Evidence → Outcome → Evaluation → Updated Guidance`

HAL may learn from recorded outcomes only when the outcome is sufficiently complete and attributable. Every learning item should retain its source events, measurement window, assumptions, and evaluation status.

Model-reported confidence is not a calibrated probability. Predictive confidence should be exposed only when evaluation demonstrates calibration on held-out, relevant outcomes. Otherwise, report evidence coverage and uncertainty in plain language.

## 11. Implementation status and sequence

### Existing foundations confirmed in the current codebase

- Authenticated chat uses server-owned tenant context and a provider capability registry.
- Gemini and Anthropic have tool-calling paths; Nemotron uses a deployment-level credential path.
- Tenant connector credentials are stored encrypted and are not returned to the browser.
- A central integration catalogue defines credential ownership, runtime maturity, consuming features, and the required health evidence for the saved connector services. The connector health endpoint reports saved configuration separately from readiness and live verification; credential-only integrations are not presented as operational.
- Territory discovery consumes a tenant-owned Gemini key and Google Maps key when configured, falling back to deployment-level credentials only when tenant keys are absent.
- The authenticated AI health diagnostic probes Gemini (including a tenant key), Nemotron, tenant Anthropic and tenant OpenAI; OpenAI requires the deployment model setting `HAL_OPENAI_MODEL`.
- The authenticated MCP gateway and HAL chat now expose the same active capability registry.
- The operator-facing System Health panel reports Gemini, Anthropic, Nemotron, and OpenAI provider diagnostics. OpenAI has a tenant-key Chat Completions adapter with bounded registered-tool execution; it remains unconfigured until the deployment supplies `HAL_OPENAI_MODEL`.
- HAL's operational context builds a lead-centred relationship view from canonical IDs, linking lifecycle events, outbound messages, Work Queue tasks, client projects, revenue records, and win/loss outcomes without creating duplicate entity storage.
- Territory search is shared by the map and HAL tool surfaces. HAL can explicitly import discovered candidates through the same ingestion service as the map UI.
- The CRM ingestion service writes a lead, lead event, human review task, Work History events, and audit record transactionally. Imported candidates remain unverified, and contact details are encrypted.
- Work-task states, approval policy, Hermes claim/receipt handling, and website connectivity checks exist.
- Deterministic application logic exists for several CRM, network, campaign, and financial operations.

### Gaps that must be closed

- Connect the OpenAI credential to a supported HAL inference adapter; it is currently stored but has no runtime adapter.
- Extend tenant-scoped credential consumption and live probes to the remaining external integrations, including email, SMS, advertising, documents, and CRM connectors.
- Configure the deployment's `HAL_OPENAI_MODEL` value, then verify tenant OpenAI credentials against the live adapter and health probe before enabling OpenAI in production workspaces.
- Ensure every model-visible capability has an active implementation and honest status.
- Complete the provider-neutral routing contract so each configured provider has an explicit model, fallback policy, timeout, and model attribution.
- Build complete, evidence-backed lifecycle handoffs between leads, audits, outreach, deals, projects, and outcomes.
- Extend executor coverage only when a bounded task contract and durable receipt exist.
- Build cross-entity context from canonical records and event relationships.
- Establish repeatable evaluation for tool accuracy, task completion, tenant isolation, and measured business outcomes.

### Delivery order

1. **Foundation contract:** capability registry, provider/integration catalogue, context contract, audit/evidence contract.
2. **Operational bridge:** discovery-to-CRM ingestion, duplicate detection, review tasks, verified website audit, and entity-linked Work History.
3. **Business lifecycle:** qualification, communication consent, approval-gated outreach, response tracking, deal and project handoffs.
4. **Execution fabric:** typed task contracts, durable claims, worker heartbeats, bounded retries, receipts, and operator recovery.
5. **Knowledge relationships:** cross-module context assembly and evidence-linked entity histories.
6. **Evaluation:** integration health, regression tests, security tests, workflow tests, and measured outcome evaluation.

## 12. Release acceptance gates

A capability is not complete because a button appears or a model describes it. It is complete only when its runtime path, authorization, error states, evidence, tests, and user-facing state agree.

For the territory-to-CRM workflow, acceptance requires:

- Search returns source-aware businesses for a requested city and trade.
- Import uses the same domain service as the map UI.
- Duplicate candidates are skipped without altering existing records.
- Each accepted candidate is tenant-scoped and starts as unverified.
- Contact data is encrypted before persistence.
- Each accepted lead has a linked human review task and Work History evidence.
- No outbound message or financial action is triggered by import.
- A second import does not create duplicate leads or duplicate active review tasks.
- Automated tests cover validation, deduplication, isolation, transaction failure, and tool registration.

For every later lifecycle capability, define equivalent acceptance gates before enabling it in the model-visible registry.
