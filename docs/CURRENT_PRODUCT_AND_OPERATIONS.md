# HAL — Current Product and Operations

**Snapshot date:** 12 December 2026  
**Repository:** `isaJrKai/Hal-Argumentatio`  
**Inspected deployed branch:** `build/enterprise-orchestration`  
**Inspected deployed commit:** `834e4cda14102fa0e69447f76e94cae9f9e7dd80`

This is the current cross-cutting status reference for HAL. It reconciles the deployed source, current service metadata, capability registry, workflow runs and the dated technical audits. Where a UI flow exists but an AI capability is not exposed, that distinction is stated explicitly.

## 1. What HAL is

HAL (Human Argumentation Layer) is a tenant-aware business operating platform. It helps an operator move from market discovery to prospect review, CRM follow-up, prepared client assets, governed work execution, communications and recorded commercial outcomes.

HAL is not intended to let a model act as an unrestricted administrator. The authenticated application owns workspace identity, data ownership, execution policy, approvals and evidence. A model can reason over the capabilities HAL exposes; it cannot create permissions by describing an action in natural language.

## 2. Capability status

| Capability | Current implementation | Status and boundary |
|---|---|---|
| Global territory discovery | Shared territory-search service, market catalogue, location enrichment and map workflow. | Implemented in the application. External provider availability depends on credentials and service access. Results remain prospect candidates until explicitly imported and reviewed. |
| Lead and CRM lifecycle | Tenant-scoped lead reads/writes, canonical stage transitions, work tasks, work events, client projects, revenue records and proposal workflows. | Implemented across supported routes. Cross-tenant access is denied by server-side ownership checks. Not every legacy domain has completed PostgreSQL migration. |
| Business identity confirmation | Current network/grounding evidence and explicit human confirmation of business identity. | Required before lead-grounded page creation and governed outreach. Evidence expires or becomes stale when the underlying identity/network snapshot changes. |
| Website connectivity | Public DNS and pinned HTTP/TLS checks. | Active in the agent capability registry as `websites.audit.connectivity`. Reports only the measurements it performs. |
| Website technical audit | Authenticated `/api/audit/website` workflow. Homepage HTML inspection, metadata/heading/viewport/structured-data checks, robots and sitemap inspection, bounded same-origin sitemap sample and Google PageSpeed Insights/Lighthouse mobile and desktop measurements. | Active in the application UI. Crawl is bounded to the homepage plus at most four sitemap pages. PageSpeed status can be measured, partial or unavailable. Scores are lab measurements, not real-user field data. Search rank, traffic, conversions and revenue loss are not measured. |
| Full website audit as an AI tool | `websites.audit.full` registry entry. | Still marked planned and not exposed to provider tool calling. The full audit is available through the application workflow, but the assistant does not receive a new unrestricted crawl tool. |
| Legacy Landing Page Studio | Authenticated generate, save and publish routes for tenant-owned page artifacts. Server-side rendering and version checks are used; pages remain drafts until explicit publication. | Existing workflow is present. Lead-grounded pages require tenant-owned, verified and human-confirmed source identity. A save is not a publish approval. |
| New typed site-builder engine | `src/siteBuilder/` contains registered skills, context validation, pipeline/renderer, truth checks, media pipeline and version-bound publishing governance. | Foundational implementation is in the deployed branch, but `WEBSITE_PUBLISH_CAPABILITY` is disabled by default and declares `routeMounted: false`. Do not describe this new engine as an active production publish path. |
| Work Queue and Work History | Tenant-owned work tasks, events, approvals and Hermes execution receipts. | Implemented for supported tasks. A task being queued is not evidence it completed; review the persisted result and event. |
| Provider-neutral AI tools | Registry exposes workspace context, bounded work tasks, financial health, campaign analysis, what-if simulation, operating-loop context, territory search and website connectivity. | Active tools are filtered from the registry and revalidated by the server dispatcher. The model cannot pass a different tenant ID to obtain another workspace's data. |
| Financial intelligence | Recorded revenue/client-project summaries, campaign anomaly screening and deterministic what-if simulations. | Available where underlying records exist. Metrics without adequate source or attribution remain unavailable; a what-if result does not change live campaign budgets. |
| Forecasting | TimesFM adapter, forecast evaluation and scheduled batch workflow. | Code exists, but the latest scheduled batch on 12 December 2026 failed because the configured database returned no contractor territories. Treat scheduled forecasting as unverified until the data source is corrected and a successful run is recorded. |

## 3. AI provider boundaries

The current chat provider selector supports Anthropic, Gemini, NVIDIA Nemotron and a Gemini-plus-Nemotron dual mode when the relevant server-verified credentials are available. Grounded search is restricted to Gemini. Anthropic uses a tenant credential passed to its server-side adapter; Gemini and Nemotron inference still depend on deployment-level credentials in the current documented wiring.

OpenAI credentials may appear in connector/settings surfaces, but there is no active OpenAI inference adapter in this branch. Do not tell users that saving an OpenAI key enables HAL to call OpenAI.

Nous Hermes is a separate configured agent-runtime integration, not an interchangeable label for OpenRouter Hermes. It requires its own server-side endpoint and API key and receives tenant- and conversation-scoped identifiers. It must not be described as verified unless a live request has succeeded.

Provider state has four distinct meanings: a secret is saved, the runtime can read it, a real diagnostic request succeeds, and a business workflow completes. A configured key proves only the first or second state. The admin provider diagnostics currently probe Gemini and Nemotron; they do not establish Anthropic, OpenAI or Nous Hermes health.

## 4. Communications and connected applications

| Channel or integration | In-repository capability | What remains unverified or unavailable |
|---|---|---|
| Resend email | Server-side Resend adapter, tenant-scoped encrypted communications outbox, idempotency, provider message IDs, signed webhook reconciliation, consent/quiet-hours checks, retries and dead-letter outcomes. | Live sender/domain verification, real recipient delivery and webhook acceptance need provider-side evidence. The GitHub Actions worker file on the Render-deployed `build/enterprise-orchestration` branch is manual-dispatch only (`workflow_dispatch`) and has no cron schedule. The default branch `main` separately carries the 30-minute cron, but its latest observed scheduled invocation exited before the HTTP request because `HAL_APP_URL` and `HAL_COMMUNICATIONS_WORKER_SECRET` were empty. The buyer-readiness branch changes missing configuration on the deployed branch to a visible failed run rather than a successful no-op. |
| Twilio SMS | Sender ownership registration, tenant credentials, explicit consent gate, quiet-hours policy, Twilio send adapter, signed callbacks and STOP/STOPALL/UNSUBSCRIBE/CANCEL/END/QUIT opt-out handling. The communications worker accepts Resend email and Twilio SMS rows. | Twilio credentials, verified sender ownership, callback registration and a real opt-in → send → callback → STOP acceptance test remain unverified. Provider submission is not delivery. |
| WhatsApp inbound | Meta signature/verification handling, verified phone-number-ID-to-tenant mapping, encrypted inbound event persistence and provider-message deduplication. | Real Meta app/webhook acceptance and a tenant inbox/reply workflow remain unverified. Unknown number mappings fail closed. |
| WhatsApp outbound | No live outbound sender is registered. | Unavailable. Composer or simulation UI must not be represented as live dispatch. |
| Google Drive | Browser-authorized Google Workspace OAuth flow and Drive helper operations exist. | Firebase/Google Cloud settings, OAuth consent, scopes and live browser operations need verification. Token handling is browser-session based, not a central server-side HAL connector. |
| Google Calendar | Read-only event listing exists. | OAuth/scope acceptance and live account access need verification. Event creation and update are not implemented in the inspected helper. |
| Gmail | Explicit Gmail API send helper exists. | OAuth/scope acceptance and controlled live send tests need verification. A successful API submission is not proof of recipient delivery. |

Consent is not inferred from a saved phone number or a provider key. The SMS consent endpoint records an operator-provided attestation and evidence note; the operator remains responsible for establishing that lawful opt-in was actually obtained.

## 5. Data, tenancy and persistence

- PostgreSQL/Drizzle is the intended production system of record and is authoritative for active domains including supported lead, project, revenue, work and communications records.
- The legacy JSON store remains in the codebase and is still imported by compatibility, migration and older paths. The branch contains a production guard for explicit `LEGACY_JSON_MODE=true`; this is not equivalent to having removed every JSON-backed code path.
- The structured ledger has PostgreSQL support and immutability controls, but the enterprise baseline still calls for migration/reconciliation evidence, backup/restore rehearsal and an explicit production cutover decision.
- Tenant IDs must come from authenticated server context. Provider tool inputs cannot select or override workspace ownership.
- Connector secrets and supported contact data are encrypted at rest. The application returns configuration state rather than raw secret values.
- The inspected Render web service is on the Free plan and has no persistent disk. Local JSON writes must not be treated as durable across restarts.

Do not claim full PostgreSQL-only persistence, complete migration-journal coverage, a rehearsed disaster-recovery process or universal field-level encryption across every historical domain.

## 6. Current deployment and release truth

| Field | Observed value |
|---|---|
| Production URL | `https://halbiz-full-application.onrender.com` |
| Render service | `halbiz-full-application` |
| Hosting | Render, Frankfurt region, Free plan |
| Configured branch | `build/enterprise-orchestration` |
| Automatic deploy | Disabled (`autoDeploy: no`, trigger `off`) |
| Latest inspected live deployment | Commit `834e4cda14102fa0e69447f76e94cae9f9e7dd80`, deployed 11 December 2026 |
| Exact-commit CI | GitHub Actions CI run 2129 passed for commit `834e4cda14102fa0e69447f76e94cae9f9e7dd80`. |
| Preview deployments | Disabled in the inspected Render service metadata. |

**Release discrepancy to resolve:** the Render service is configured to run `build/enterprise-orchestration`, the head branch of draft PR #124. The PR description says that the branch is not a production release and does not deploy. Render metadata and its latest live deployment show that the branch is in fact the configured production source. The documentation and PR release boundary must be reconciled before anyone switches the service to `main`, merges the PR or changes deployment automation.

The Render deployment was reported as live when inspected. That is a deployment state, not a claim that every integration, migration or business workflow is healthy.

## 7. Current scheduled and manual-work evidence

- **Communications Outbox Worker:** default branch `main` has a `*/30` cron. The latest observed run #109 was a real schedule event on 11 December 2026 at 19:18 UTC, but it reported `success` after exiting before the POST because `HAL_APP_URL` and `HAL_COMMUNICATIONS_WORKER_SECRET` were empty. The Render source branch `build/enterprise-orchestration` has only `workflow_dispatch` and no cron schedule. The buyer-readiness branch changes missing configuration to a visible failure on the enterprise branch; it does not update the `main` schedule.
- **TimesFM batch:** the six-hour schedule is present on default branch `main`. Latest run #163 (12 December 2026) was scheduled from `main`, installed the Python inference dependencies and then failed with `No contractor territories were found in the configured database`. PR #157 adds a read-only preflight on `build/enterprise-orchestration`, but it does not change `main`; the scheduled job will not use that preflight until the branch/release path is reconciled. This is a data/configuration blocker, not a successful forecast.
- **CI for the deployed commit:** run 2129 passed. Do not substitute a CI result from another SHA or branch when reporting release evidence.

## 8. Developer workflow

Use Bun 1.4.4 and the single `bun.lock` dependency contract:

```bash
bun install --frozen-lockfile
bun run dev
bun run lint
bun run test
bun run test:db
bun run test:communications
bun run test:security
bun run test:orchestration
bun run test:architecture
bun run build
```

Start with `.env.example` and `docs/ENVIRONMENT_AND_CREDENTIAL_OWNERSHIP.md`. Never paste production values into source control or browser bundles. Use a dedicated test database and non-production test recipients.

## 9. Near-term documentation and release gates

1. Reconcile the Render source branch with PR #124's stated release boundary. Keep automatic deployment disabled until the intended source is explicit.
2. Provision the Communications Outbox Worker URL and shared secret in the correct protected locations, then run a controlled test with a consented test recipient and verify the outbox plus provider callback.
3. Fix the TimesFM data source so scheduled batch execution receives valid tenant territory history; then record a successful forecast and evaluation run.
4. Complete domain-by-domain PostgreSQL/legacy JSON reconciliation and a tested backup/restore path before claiming full persistence cutover.
5. Complete real provider acceptance tests separately for Resend, Twilio, Meta and Google Workspace. Never infer connectivity from a saved secret.
6. Keep the new typed website publish capability disabled until its route is mounted, version-bound approval is connected to the real executor, and browser/integration tests prove the complete flow.

## 10. Source references

- `src/services/ai/capabilityRegistry.ts` and `src/services/mcp/dispatcher.ts` — provider-visible capability surface and server-side execution.
- `src/services/websiteAudit.ts` and `server.ts` — bounded website inspection and authenticated audit route.
- `src/siteBuilder/publishGovernance.ts` — disabled version-bound publishing contract for the new site-builder engine.
- `src/services/communications/` — provider adapters, consent, quiet-hours, outbox worker, retry and reconciliation code.
- `docs/ENTERPRISE_BASELINE.md` — incremental modular-monolith baseline and architecture checkpoint.
- `docs/DATABASE_PERSISTENCE_AUDIT.md` — domain-by-domain persistence findings and remaining cutover work.
- `docs/SECURITY_MULTI_TENANT_AUDIT.md` — tenant and security audit evidence.
- `docs/AI_PROVIDER_VERIFICATION_MATRIX.md` — provider adapters and credential/runtime boundaries.
- `docs/COMMUNICATIONS_INTEGRATIONS_STATUS.md` — channel-level implementation and external acceptance requirements.