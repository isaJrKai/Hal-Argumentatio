# HAL — Buyer Due-Diligence and Readiness Snapshot

**Snapshot date:** 12 December 2026 (Africa/Kampala)  
**Repository:** `isaJrKai/Hal-Argumentatio`  
**Reviewed application branch:** `build/enterprise-orchestration`  
**Reviewed source revision:** `1aaed02352ae0311331cee4e7a808716e7a9d9d4`  
**Hosted application:** https://halbiz-full-application.onrender.com

> **Purpose.** This is a candid, evidence-led buyer briefing. It distinguishes working code, deployed configuration, database records, third-party configuration and independently confirmed outcomes. It is not a security certification, accounting audit, formal valuation or proof that every production request path was exercised.

## 1. Executive buyer position

HAL is a substantial early-stage business operations platform with real application code, a hosted web service, tenant-scoped PostgreSQL infrastructure, AI-assisted workflows, territory discovery, CRM functions, website inspection, a legacy landing-page studio, communications adapters and a newer typed site-builder foundation.

**The defensible commercial description today is:**

> HAL is an early-stage, AI-assisted business operations platform. It provides a unified workspace for territory discovery, prospect management, business workflows, website inspection, prepared customer assets and governed AI assistance. Its architecture and core modules are implemented, while selected provider integrations, automated delivery, forecasting data and the newer site-publishing engine remain in staged or unverified status.

HAL is **demoable as a software product**. The evidence does not yet support describing it as a mature, revenue-producing SaaS business with verified recurring revenue, proven retention, reliable autonomous communications, live WhatsApp outbound, operational forecasting or fully migrated persistence.

### Readiness at a glance

| Area | Evidence-backed status | Buyer interpretation |
|---|---|---|
| Product | Broad application and service implementation; post-merge CI passed | Real software/IP, not merely a mock-up |
| Commercial traction | 24 contractor/account rows, 190 audit events, 6 leads; no revenue records or invoices | Early usage signals; no verified ARR or paying-customer base |
| Communications | Resend/Twilio code and consent/outbox engine; `main` has a 30-minute scheduled workflow but it no-ops without secrets, while the Render source branch is manual-only | Integration foundations exist; automated delivery is not operationally verified |
| WhatsApp | Signed inbound implementation; no outbound sender | Inbound groundwork only |
| Forecasting | TimesFM batch code and schedule; forecast database/data source fails readiness | Not a usable customer forecasting service today |
| Persistence | Current Neon schema/migrations present; legacy JSON compatibility remains | PostgreSQL-backed core with remaining cutover/recovery work |
| Site builder | Existing Landing Page Studio routes; newer typed publisher disabled and unmounted | Demonstrate the legacy studio; do not promise the new publisher |
| Hosting | Live Render Free service; auto-deploy off; no persistent disk | Hosted demonstration/early deployment, not production SLA infrastructure |

## 2. Commercial traction — what the records actually show

A read-only aggregate inspection of the best-matching HAL Neon project (`halAI intelligence`, branch `production`) produced the following counts. The project name, production-labeled branch and schema align with the application, but the masked Render `DATABASE_URL` means the exact live connection target is not yet proven:

| Measure | Observed database value |
|---|---:|
| Contractor/account records | 24 |
| Active accounts | 23 |
| Suspended accounts | 1 |
| Active admin accounts | 2 |
| Active standard-user accounts | 21 |
| Leads | 6 |
| Leads marked `won` | 4 |
| Leads marked `new` | 2 |
| Revenue records | 0 |
| Invoices | 0 |
| Invoice payments | 0 |
| Lead attribution records | 5 |
| Revenue recommendation records | 9 (6 executed, 2 proposed, 1 pending) |
| Revenue outcome-observation records | 6 (all `pending_observation` / `insufficient_data`) |
| Campaign records | 0 |
| Google Ads daily performance rows | 0 |
| Forecast rows | 0 |
| Client projects | 0 |

The six leads are attributed in the database to five `google_ads` source rows and one manual source row. There are also five attribution records. HAL has nine revenue recommendations, six marked executed, but the six linked outcome-observation records are all `pending_observation` with `insufficient_data` classification. Those statuses demonstrate recommendation/measurement workflows, not booked income. The four `won` lead lifecycle statuses are **not** evidence that money was invoiced, collected or recognised: the revenue ledger, invoices and payments tables are empty.

The database has 190 audit events. The most frequent include 69 lead-view changes, 25 map dashboard mounts, 20 registration-success events, 17 Hermes Lab artifact-generation events, 13 Google login-success events, 9 buyer-demo logins, 6 map territory searches and 4 login-success events. These are event counts, not unique users, active customers, paid accounts or retained cohorts. All 24 `last_login_at` fields are NULL, so that field cannot be used to calculate recency or retention.

**Commercial conclusion:** there is credible evidence of account creation and product interaction, but no verified MRR, ARR, customer lifetime value, churn, renewal rate, paid conversion, recognised revenue or audited profit. Do not present the 24 accounts or four `won` leads as 24 paying customers or four closed cash sales.

**What is needed to establish traction:**
1. A named customer/account schedule showing which accounts are genuine external businesses, internal/test/demo, active, paying or suspended.
2. Actual signed contracts/subscriptions and payment-provider/bank evidence.
3. Invoices and payment records reconciled to the revenue ledger.
4. A consistent definition of active customer and monthly cohort/retention reporting.
5. An owner-reviewed statement separating founder/internal usage, free users, pilots and paying customers.

## 3. Communications — built, configured and delivered are different states

### Implemented in the application

The current branch contains:
- A PostgreSQL communications outbox with tenant ownership, encrypted recipient/content fields, idempotency keys and delivery-state fields.
- An atomic worker claim using `FOR UPDATE SKIP LOCKED`.
- Consent and channel eligibility checks that fail closed when the check is absent or unavailable.
- Quiet-hours deferral, bounded retries, terminal/dead-letter outcomes and manual reconciliation for ambiguous provider outcomes.
- A Resend email adapter and signed webhook reconciliation.
- A Twilio SMS adapter, tenant sender-registration path, E.164 checks, signed callback handling and opt-out keyword processing.

This is meaningful engineering. Unit tests exercise policy and dispatch state transitions. Test results do not prove that an external provider account is configured or that a real message reached a recipient.

### Current operational state

- The default branch `main` currently has a `*/30` cron schedule. The inspected scheduled run #109 (11 December 2026, 19:18 UTC) was genuinely triggered by `schedule`, but its log showed empty `HAL_APP_URL` and `HAL_COMMUNICATIONS_WORKER_SECRET` values; it exited 0 before the HTTP POST. The green result therefore represented a no-op, not a dispatch.
- Render is configured to deploy `build/enterprise-orchestration`. The workflow file on that branch has only `workflow_dispatch` and no cron schedule. So the default-branch scheduler and deployed source branch are not aligned, and neither provides evidence of a working periodic sender.
- The buyer-readiness PR changes missing URL/secret handling on the enterprise branch to a visible non-zero failure instead of a successful no-op. It does not change `main`; the branch mismatch still requires deliberate reconciliation.
- The inspected Render environment-variable name list did not include `HAL_COMMUNICATIONS_WORKER_SECRET`, `RESEND_API_KEY`, `TWILIO_ACCOUNT_SID` or `TWILIO_AUTH_TOKEN`. This list does not reveal values and does not rule out another credential source, but it is not evidence of these integrations being provisioned on the service.
- The current HAL database has zero outbox rows, consent records, opt-out records and connector-credential rows.
- No controlled provider acceptance → signed callback → recorded delivery test was established in this review.

**Commercial conclusion:** describe communications as integrated code paths and a governed outbox design. A cron exists on `main`, but the last scheduled run did no work because configuration was missing; the deployed enterprise branch has no cron trigger. Do not claim automatic scheduled email/SMS delivery or verified message delivery.

### What would close the gap

1. Choose the sender/provider and confirm the customer-owned account/domain/number.
2. Configure the same strong random worker secret in the HAL Render service and GitHub Actions secret store. Set the canonical HTTPS `HAL_APP_URL` GitHub Actions variable. Never put secret values in source code or a buyer pack.
3. Configure the Resend webhook or Twilio status callback using the exact production callback URLs.
4. Use a controlled tenant and recipient who has affirmatively consented. Record the consent source/evidence; a saved phone number is not consent.
5. Send one test message, capture the provider message ID, verify the signed callback updates the same tenant's outbox row, and test STOP/opt-out suppression.
6. After this acceptance test, reconcile the workflow files on `main` and `build/enterprise-orchestration`, choose one source of truth for the schedule, and monitor actual claimed/submitted/delivered counts.

No provider secrets or customer consent were invented or changed during this review.

## 4. WhatsApp — inbound groundwork, no outbound service

### Implemented

The repository contains Meta webhook verification/signature checks, a phone-number-ID-to-tenant mapping, encrypted inbound-event storage and provider-message deduplication. Unknown mappings fail closed.

### Not operationally demonstrated

- The current HAL database has zero WhatsApp phone-number mappings and zero inbound events.
- A real Meta Business app/phone number/token/webhook subscription acceptance test was not evidenced.
- The branch does not register a live WhatsApp outbound sender. A composer, simulated action or inbound event handler is not outbound messaging.

**Commercial conclusion:** call this “WhatsApp inbound integration groundwork.” Do not sell or demonstrate it as a live two-way WhatsApp channel or bulk messaging feature.

### Required to activate

A customer-controlled Meta Business account, verified sender number, app credentials, webhook subscription and a real signed test are required. An actual tenant inbox/reply workflow and a compliant outbound sender/template path must be implemented and verified before outbound capability is represented as available.

## 5. Forecasting — model code exists; the data prerequisite is absent

### Observed failure

The TimesFM batch workflow on default branch `main` has a six-hour schedule and can also be manually dispatched. The last inspected run (#163, 12 December 2026) was a scheduled run from `main` and failed with:

`No contractor territories were found in the configured database; verify HAL_FORECAST_DATABASE_URL.`

The batch code expects contractor city/trade information and Google Ads daily-performance history. It only admits weekly series with at least eight complete consecutive weeks and sufficient daily records. That is a meaningful data requirement; the model cannot create historical observations that do not exist.

### Cross-database findings

Two HAL-related Neon projects were visible:

- **`halAI intelligence`** is the best-matching current enterprise database: it contains the recent tenant-aware schema, migrations 001–008, communications tables and typed site-builder tables. It has 24 contractor/account rows but zero `google_ads_daily_performance` rows and zero forecasts.
- **`HalBiz`** is an older/legacy project: its contractor and lead tables are empty and it lacks the newer communications and site-builder tables. Its compute activity around the failed scheduled batch is consistent with it having been queried by the job.

The actual `HAL_FORECAST_DATABASE_URL` secret value is not visible through the connected GitHub/Render metadata, so the exact URL-to-project relationship cannot be proven from this inspection. The failure message plus the empty legacy project make a wrong/stale forecast database target a strong lead to verify, not a fact to state as confirmed.

Even after correcting the secret to the current database, forecasts will remain unavailable until Google Ads data is imported and satisfies the eight-week territory/trade requirements.

### Change made for the buyer-readiness branch

A lightweight, read-only database preflight is being added before the expensive PyTorch/TimesFM dependencies install. It mirrors the batch's territory selection and city/trade matching, then requires at least one non-flat positive conversion series with eight complete consecutive weeks before allowing the model dependencies to install. It prints aggregate counts only. Unit tests and CI compilation are included.

This change improves diagnosis and avoids wasted inference setup on an empty/wrong source. It does **not** create historical Ads records, make a model forecast, or claim forecasting is live. It is on the buyer-readiness PR against `build/enterprise-orchestration`, not on `main`. The last scheduled run #163 executed from `main`, so the new preflight will not protect the default-branch schedule until the branch/release path is deliberately reconciled. It is not deployed.

### Required to activate

1. Reconcile the scheduled TimesFM workflow and source code across `main` and `build/enterprise-orchestration`; PR #157 targets the latter, while the failed scheduled run #163 used `main`.
2. Verify the `HAL_FORECAST_DATABASE_URL` target in GitHub Actions settings without disclosing the secret value.
3. Point it to the intended production database/branch only after owner verification.
4. Import authorised Google Ads daily data for relevant contractor/territory/trade scopes.
5. Verify at least eight complete consecutive weekly observations per eligible series.
6. Run the batch, check saved forecasts and source assumptions, then evaluate predictions against actual outcomes.

## 6. Persistence — PostgreSQL is present, but don't claim the migration is complete

### Positive evidence

- The current enterprise Neon database contains the modern HAL schema, including leads, communications/outbox, invoices/payments, work tasks, audit logs, versioned sites and tool/workflow execution records.
- The `app_schema_migrations` table records eight applied migrations through `20261211_008_territory_search_capability` on 11 December 2026.
- Render's environment-name list includes `DATABASE_URL` and `HAL_STRUCTURED_LEDGER_POSTGRES_ENABLED`; the latter is set in Render configuration.
- The root application bootstrap initialises PostgreSQL and verifies the structured ledger when the production setting is enabled. Production endpoints explicitly reject the old JSON import and the sample roadmap transaction simulator.

### Remaining limitation

The codebase still contains `src/db/db.ts`, a legacy JSON file store with read/write methods, and root-server compatibility paths. The structured ledger and several core application domains use PostgreSQL, but it is not accurate to say every domain has completed a PostgreSQL-only cutover. The current production configuration also has no Render persistent disk, so local JSON files on that service cannot be treated as durable across restarts.

The current HAL database has no recorded data in the newer business profile/site-builder or communications tables. This can be a legitimate clean starting state, but it also means a buyer cannot be shown populated live customer communications, published typed sites, invoices or message delivery history from those records.

### Database-target caveat

The Render service has a `DATABASE_URL` key, but the value is masked by the connected service interface. The current `halAI intelligence` Neon project is the best schema/migration match; this review cannot cryptographically or directly prove that the deployed Render `DATABASE_URL` points to that exact project/branch. The legacy `HalBiz` project is empty and lacks the new tables. Verify the Render connection target from the owner dashboard before making a production cutover or promising database lineage.

### Buyer-ready requirements

- Confirm the production connection string target and branch with the owner (do not paste it into a deck or PR).
- Produce a timestamped, encrypted database backup and demonstrate a restore to an isolated temporary database.
- Reconcile any legacy JSON/export records against PostgreSQL before retiring compatibility code.
- Inventory all remaining legacy readers/writers and make their production behaviour explicit.
- Document recovery objectives, backup retention, encryption/key ownership and transfer procedure.

No production database writes, migrations, backups or secret changes were made for this review.

## 7. Site builder — distinguish the legacy studio from the new engine

### Existing functionality

The application source contains authenticated Landing Page Studio routes for AI generation, section regeneration, saving a tenant-owned artifact in PostgreSQL and approving a saved version hash for publication. The public route `GET /landing/:id` and JSON route `GET /api/public/landing/:id` both call `hasOwnedLandingPageConfig`, which requires `content.pageConfig` to be an object whose `id` and `contractorId` match the artifact row. A read-only database check found 10 `landing_page` artifacts marked `ready` and one draft, but **all 11 have no `pageConfig` at all** (the ready rows contain only `renderedOutput`, `structuredData` and `summary`). Consequently the current source's public routes reject those stored rows; the `ready` label is stale and must not be described as a live published page. The current save route writes the required ownership-bound config for new drafts, but this review did not create or publish a new page. This is not evidence of custom-domain setup, a static-site hosting provider or a functioning new typed deployment engine.

### New typed site-builder

The newer `src/siteBuilder/` implementation includes typed skills, a pipeline/renderer, proof-asset context validation, truth checks and version-bound publication governance. Its own capability declaration explicitly says:

- `enabledByDefault: false`
- `routeMounted: false`

The database schema has `business_profiles`, `sites`, `site_versions`, `site_deployments` and `media_assets`, but each of these tables had zero rows in the inspected current HAL database. The table `pages` was also empty.

**Commercial conclusion:** HAL has a functioning legacy Landing Page Studio code path and a newer, governed site-builder foundation. The newer engine is not yet a customer-facing production publisher. Do not claim customers can already publish through the typed site-builder.

### Activation gates

Mount the correct tenant-authenticated route, connect real persistence/repository adapters, provide an actual static deployment provider, require current proof and human approval bound to the immutable content hash, independently verify the live URL, then complete a browser acceptance test and rollback/reconciliation test. Keep publishing disabled until all of those conditions pass.

## 8. Hosting and release status

The inspected Render service is:

| Item | Observed state |
|---|---|
| Service | `halbiz-full-application` |
| URL | https://halbiz-full-application.onrender.com |
| Region | Frankfurt |
| Plan | Free |
| Instance count | 1 |
| Configured branch | `build/enterprise-orchestration` |
| Auto-deploy | Disabled |
| Persistent disk | None configured |
| Health check path | `/api/ready` |

The latest inspected live deployment is commit `834e4cda14102fa0e69447f76e94cae9f9e7dd80`, deployed 11 December 2026. The documentation PR #156 was merged into the configured branch as `1aaed02352ae0311331cee4e7a808716e7a9d9d4`; post-merge CI run #2131 passed, but that commit has **not** been deployed because Render auto-deploy is off. A separate buyer-readiness PR is also not deployed.

This means the hosted application is available for a demonstration, but the buyer should be told that the latest documentation and preflight improvements are repository changes, not changes already running in the live app.

The free hosting plan is not an uptime, support or performance SLA. A commercial handover should decide who owns the Render account, domain, database, provider accounts, secrets and billing, and whether a paid hosting plan is required. No upgrade or paid resource has been purchased.

### Runtime evidence sampled on 12 December 2026

Render application logs show startup sequences at approximately 11:06 UTC and 11:35 UTC. During initial boot, the supervisor logged a readiness wait and a 503/TypeError while the database was still initialising. The same startup sequences subsequently logged successful structured-ledger verification, the application database schema ready, eight migrations already applied, and the orchestration worker started. The later sequence followed a SIGTERM/drain event; this review did not establish the cause, so it is not labelled as a crash or deployment failure.

The sampled Render log query returned no error/warning-level entries, but HTTP request-count and latency metrics were empty in the inspected interval. Therefore these logs support that database bootstrap and worker startup completed, but they do not establish continuous availability, user traffic volume or an uptime percentage.

## 9. Buyer demonstration script — keep the story honest

Suggested order for a short live demonstration:

1. **Workspace and governance:** sign in with an approved demo account; show the tenant workspace and where human approval is required.
2. **Territory discovery:** perform a real, bounded search and explain that discovered businesses are prospects until their identity is reviewed.
3. **CRM:** open a lead, show its source and lifecycle. Do not imply a `won` status is a paid invoice.
4. **Website inspection:** show the actual bounded technical audit and distinguish observed technical measurements from traffic, ranking, conversions or revenue.
5. **Landing Page Studio:** only show generation/draft editing if the hosted flow can be verified in the approved demo account. Do not open the old `ready` artifacts as live customer pages: all stored landing-page artifacts currently fail the public-route ownership guard. State clearly that the new typed publisher remains gated.
6. **Work and AI assistance:** show a persisted work/task outcome and the evidence attached to it, not only a model-generated response.
7. **Financial view:** explain that the application supports recorded revenue and deterministic scenarios, but this current database snapshot has no invoice, payment or revenue records.

Avoid sending a message during the demonstration unless the recipient has explicitly consented and the provider route has been tested. Avoid importing sample or synthetic customer data into production to make the dashboard look populated.

## 10. Claims table — what may and may not be said

| Safe, evidence-aligned statement | Do not say yet |
|---|---|
| “HAL has 24 account records in the inspected current database.” | “HAL has 24 paying customers.” |
| “The system records 6 leads, 4 currently in a won lifecycle stage.” | “HAL has closed four cash sales.” |
| “The outbox, consent and provider adapters are implemented and tested in code.” | “HAL automatically sends and delivers email/SMS today.” |
| “WhatsApp inbound verification and event-storage code exists.” | “WhatsApp outbound is live.” |
| “TimesFM forecasting code and a scheduled workflow exist.” | “Forecasting is operational and producing validated predictions.” |
| “PostgreSQL is the configured system of record for several core domains; migrations 001–008 are recorded.” | “The entire application is fully PostgreSQL-only and disaster-recovery tested.” |
| “Landing Page Studio generation/save/approval routes exist; current stored landing-page artifacts fail the public-route ownership guard. The new typed publisher is gated.” | “HAL currently has verified live customer websites or custom-domain publishing.” |
| “The application is hosted on Render and accessible.” | “HAL has enterprise-grade uptime/SLA hosting.” |

## 11. Prioritised close-out plan

### Before a buyer walkthrough
- Use an approved demo account and inspect the live app once end-to-end.
- Prepare a 1-page architecture and capability map using the distinction between active, staged and planned features.
- Show the real current data counts above; do not seed/fabricate customer revenue or messages.
- Present the TimesFM preflight PR as a reliability improvement under CI, not as a completed forecasting service.

### Before accepting a production SaaS buyer
- Confirm Render `DATABASE_URL` and GitHub `HAL_FORECAST_DATABASE_URL` targets.
- Configure communications credentials and complete the controlled consent/delivery/callback/STOP test.
- Decide whether WhatsApp inbound/outbound is in the sale scope; build and verify outbound separately.
- Import and validate at least eight weeks of eligible Google Ads source data before presenting forecast output.
- Complete legacy persistence reconciliation and a restore rehearsal.
- Finish the typed site-builder route/provider/approval/verification path or explicitly exclude it from the sale.
- Agree hosting tier, account ownership, domains, secret rotation, operational support, monitoring and backup responsibility.

### Dependencies that cannot honestly be “completed” by code alone

External provider accounts/credentials, sender verification, lawful recipient consent, a verified Meta Business number, genuine Google Ads history, signed customer contracts, invoice/payment evidence, a database restore drill and a paid hosting/SLA decision require the owner's accounts, real source material or business decisions. No agent can responsibly manufacture those facts.

## 12. Evidence and limitations

This snapshot combines:
- GitHub source inspection of `build/enterprise-orchestration` and the merged docs revision.
- GitHub Actions evidence, including successful post-merge CI run #2131 and the observed TimesFM/communications workflow behaviour.
- Render service metadata and environment-variable **names only**. Secret values are not exposed.
- Read-only aggregate SQL and schema inspection of the two HAL-related Neon production projects and their default branches.
- Static code review of the workflow, communications, forecasting, persistence and site-builder implementations.

**Important limitation:** because the Render `DATABASE_URL` and GitHub `HAL_FORECAST_DATABASE_URL` secret values are masked, this inspection cannot prove which exact Neon project/branch the running web service or batch workflow uses. A direct owner-side connection-target verification is a required diligence item. No production writes, migrations, message sends, secret changes, paid upgrades or Render deployments were performed during this review.
