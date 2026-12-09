# HAL enterprise rebuild baseline

**Baseline revision:** `fad1630336d81b80892c09579d23cdfaa0b1e7e2`  
**Working branch:** `build/enterprise-orchestration`  
**Baseline date:** 9 December 2026  
**Status:** Phase 0 baseline captured; Phase 1 application-boundary extraction started. This is not a release or production-readiness certificate.

## Executive finding

HAL has valuable production foundations, especially tenant-scoped work records, encrypted connector and contact paths, an operational event ledger, authenticated MCP dispatch, approval-aware Hermes task execution and signed provider webhook verification. The main weakness is that these foundations do not yet form one authoritative execution system.

The repository is a modularity-in-progress, not a cleanly separated application. The root `server.ts` is approximately 642 KB of Express setup, route registration, domain SQL, integration logic and startup behaviour. It imports both the PostgreSQL/Drizzle adapter and the legacy JSON singleton. External communications have more than one send path. Hermes task execution has durable claims and fencing behaviour but no continuously polling general-purpose worker. Internal messages, work tasks and notifications exist as separate concepts, not as a unified collaboration subsystem.

The correct response is an incremental modular-monolith rebuild with separate web and worker processes. It is not a microservice split and it is not a replacement of existing domain capabilities.

## Source-backed baseline

| Area | Current state at baseline | Evidence / consequence |
|---|---|---|
| HTTP application | Express app and middleware are constructed inside `server.ts`; the same file owns a large route surface and the listener startup. | Route registration, static serving and startup all live in the root file. |
| Persistence | `src/db/index.ts` provides PostgreSQL/Drizzle and fails closed in production when database configuration is missing. `src/db/db.ts` independently constructs a JSON-backed singleton at `data/db.json`. | The root server imports both adapters. PostgreSQL being configured does not make every domain PostgreSQL-authoritative. |
| Legacy state | The persistence audit records 16 direct legacy `db.*()` expressions in `server.ts` at its inspected revision. | This is a source-level count, not proof that all 16 are reachable production routes. The new inventory script recalculates it on the branch. |
| Work execution | Work tasks, work events and Hermes task claim/receipt helpers exist. | The existing Hermes claim path includes tenant checks and attempt fencing that must be preserved. |
| Worker runtime | Hermes execution is invoked by authenticated Work Queue/MCP requests. | No general continuously polling worker entrypoint or package script existed at baseline. |
| Orchestration | There is no common command + versioned workflow definition/run/step + payload-bound approval + execution-receipt model. | Existing work tasks, scheduler jobs, loops and Hermes queue have separate semantics. |
| Policy | Task approval includes text scanning for action words, alongside task-specific approval checks. | Text scanning remains a defence-in-depth signal; it is not safe as the policy authority. |
| External communications | Resend email, Twilio SMS and inbound WhatsApp/webhook capabilities exist in separate paths. | Synchronous route sends and provider-specific reconciliation must be unified behind one policy/outbox lifecycle. |
| Internal collaboration | Chat messages, tasks, staff records, work events and basic notifications exist. | No shared tenant thread/participant/mention/escalation model or durable notification-delivery worker was present. |
| UI | The app has many lazy-loaded specialist panels and a broad navigation model. | Consolidate entry points without deleting capabilities or inventing a fake due-work view. |
| Dependency management | `package.json` declares Bun, but both `bun.lock` and `package-lock.json` exist. CI installs using Bun but invokes several commands through npm. | Dependency resolution and CI execution need one package-manager contract. |

## Phase 0 inventory requirements

The branch adds `scripts/enterprise-inventory.ts`, which scans source files and reports:

- Route registrations and methods in the current Express composition root.
- Direct legacy database calls and imports.
- Direct provider invocation sites.
- References to `data/db.json`.
- Worker-like package scripts and scheduled workflows.
- Lockfiles and package-manager declaration.
- Application-composition modules.

The inventory deliberately reports source locations/counts rather than inferring runtime reachability. It is a repeatable baseline tool; the numbers must be regenerated after each extraction phase.

## Architecture principles

1. PostgreSQL is the production system of record. Legacy JSON is an explicit local/demo/import source only, never a production fallback.
2. The modular monolith remains one codebase and one release unit initially; the HTTP and worker processes have separate entrypoints.
3. Commands request actions; workflows coordinate; tasks represent assignable work; domain events record facts; internal messages and notifications communicate those facts.
4. Tenant identity comes from authenticated server context, never request payloads or AI arguments.
5. Every consequential operation has an idempotency key and a typed capability.
6. Approval is bound to the exact immutable input hash and expires; approval cannot be reused after payload mutation.
7. Worker claims are transactional and fenced by a lease token plus attempt number. Stale executors cannot complete later attempts.
8. External provider acceptance is not delivery. Ambiguous external results are reconciled, never blindly resent.
9. Every terminal execution produces a structured receipt and factual domain event.
10. Internal notifications are durable PostgreSQL records; SSE is a refresh transport, not the source of truth.
11. Provider availability, configured credentials, health and verified delivery are separate facts.
12. Existing encryption, signed webhook validation, tenant isolation and human approvals remain intact.

## Phase 1 implementation checkpoint

The first extraction moves HTTP construction and transport middleware into `src/app/createApp.ts`. It establishes request and correlation IDs with `AsyncLocalStorage` before parsing request bodies. Original raw JSON bytes are still captured for signed webhook verification, and the existing 100 KB body limits are preserved. Explicit CORS origin parsing and enforcement now live in `src/app/cors.ts` and are installed by the same composition boundary.

Liveness and readiness have been extracted to `src/app/routes/healthRoutes.ts`. Liveness is independent of database state. Readiness checks bootstrap state and the same application PostgreSQL pool, reports missing required tables and releases its client in all cases. `server.ts` registers these routes with injected state/pool accessors. After the existing authentication middleware resolves the account from PostgreSQL, the authenticated workspace and actor are added to the per-request context; untrusted request payloads are never used for these values.

`server.ts` now obtains the Express instance from `createApp()`; most domain routes are still registered in the composition root. This is an initial boundary, not a claim that all route modules have been extracted.

System PostgreSQL/crypto diagnostics have also been extracted to `src/app/routes/systemRoutes.ts` with authentication, pool and cryptography dependencies injected by the composition root. Database and crypto failure responses no longer echo raw connection or provider exception messages.

The HTTP listener is created through `src/app/httpServer.ts`; `src/app/shutdown.ts` provides a bounded SIGTERM/SIGINT drain path that closes the development Vite server and PostgreSQL pool after the HTTP listener has drained. This closes a lifecycle gap, but it does not yet move background job execution out of the web process. The existing conversion-outbox polling interval remains in the root startup path and is explicitly queued for migration to the independent worker in Phase 3.

New integration tests cover request-ID generation, safe upstream ID propagation, rejection of log-injection identifiers, original webhook-body capture, exact CORS allow-list behaviour, liveness/readiness state, authenticated system diagnostics and safe API error forwarding. The API error boundary produces structured 404/error responses with request IDs and omits raw exception messages from both responses and logs. An `asyncRoute` adapter is available to route async failures through Express 4's error pipeline; route-by-route adoption remains part of extraction.

## Phase 1 additional implementation checkpoint

The community-preview entry middleware and its public-link settings have been extracted to `src/app/publicLinkAccess.ts`. The existing behavior is preserved: preview-host/Reddit detection, kill switch, process-local IP and AI limits, destructive DELETE blocking, and the authenticated administrator mode endpoint. The in-memory limit remains instance-local and is only a best-effort single-instance control; a shared/distributed rate-limit service is still an operations hardening item.

An explicit legacy JSON guard now rejects `APP_ENV=production` together with `LEGACY_JSON_MODE=true`. It does not yet disable the JSON singleton in ordinary production startup: active code paths still depend on it. That broader production cutover remains Phase 2 and requires the controlled importer, reconciliation and route-by-route migration evidence first.

The first GitHub Actions run on the earlier PR head completed. Bun installation, the sole-lockfile policy and TimesFM Python tests passed. TypeScript failed on two incorrect relative imports in the new public-link module; those paths have since been corrected on the branch. Because the run tested the earlier head, it is not verification of the current commit. A fresh run against the current head remains required. The same audit reported cross-spawn and ws advisories; the repository manifest and Bun lockfile now pin cross-spawn 7.1.1 and ws 8.23.1, but the refreshed production audit must still run successfully before this remediation is accepted.

## Deliberately not changed in Phase 0/1

- No production JSON reads/writes are disabled before domain inventory, import evidence and route cutover are complete.
- No data tables or customer records are destructively migrated.
- No foreign keys are added before orphan audits.
- No provider credentials or live external sends are used in automated tests.
- Existing Hermes execution permissions and receipt logic are not broadened.
- No WhatsApp outbound support is advertised or enabled.
- No direct merge to `main` and no production deployment are performed from this branch.

## Verification boundary

At the start of this work, the repository's latest inspected `main` revision is the baseline SHA above. The current CI workflow uses PostgreSQL 16 and Bun setup, but does not yet run the complete enterprise acceptance programme. Baseline inventory output, TypeScript checks, tests, build and browser checks must be attached to the pull request as they are executed.

Production acceptance still requires a controlled database backup, migration rehearsal, provider configuration review, isolated test workspace and operator-approved test recipients.
