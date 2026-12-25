# HAL — Human Argumentation Layer

HAL is a multi-tenant business operating platform for operators, agencies and consultancies. It connects territory discovery, prospect verification, CRM, work execution, client-facing assets, communications and recorded financial outcomes in one workspace.

HAL is designed around a simple rule: **AI can investigate, recommend and prepare work; HAL enforces tenant boundaries, evidence requirements and human approval before consequential actions.** It is not a promise of fully autonomous business operations.

## What HAL does

| Area | Current capability | Important boundary |
|---|---|---|
| **Territory discovery** | Search business territories, inspect sourced prospect details, enrich locations and review candidates before importing them. | Search results are candidates, not verified customers. Import and identity review remain explicit actions. |
| **Prospect and CRM management** | Tenant-scoped leads, lifecycle transitions, ownership checks, follow-up tasks, work history, client projects and recorded revenue. | A provider result or a lead score does not replace human confirmation of the business identity. |
| **Website inspection** | The authenticated website-audit workflow checks public DNS and HTTP/TLS reachability, inspects homepage HTML and a bounded same-origin sitemap sample, and requests mobile/desktop PageSpeed Insights measurements. | This is not a full-site crawl or a measurement of search ranking, traffic, conversions or lost revenue. Lighthouse values are lab measurements; unavailable measurements stay unavailable. |
| **Landing pages and documents** | Landing Page Studio creates and saves tenant-owned page drafts. Proposal, contract and document workflows support review before external use. | Lead-grounded pages require current evidence and human identity confirmation. Draft generation is not approval to publish. |
| **Work and AI assistance** | A contextual assistant, bounded HAL capability tools, a durable Work Queue, Work History and Hermes task execution. | The model does not choose tenant identity or bypass server-side policy. External communications, spend, contracts and destructive operations require the applicable approval and policy checks. |
| **Financial intelligence** | Recorded revenue and client-project information, financial summaries, campaign anomaly screening and deterministic what-if simulations. | Unsupported CAC, LTV, runway, churn, forecasts or attribution are not filled with invented values. |
| **Communications and connected apps** | Resend email, Twilio SMS, signed WhatsApp inbound handling and Google Workspace code paths are present. | Implementation, provider configuration, scheduled execution and confirmed delivery are separate states. See the integration status below. |

For implementation-level status and known operating limits, see [Current product and operations](docs/CURRENT_PRODUCT_AND_OPERATIONS.md).

## Product and security principles

- **Tenant first:** authenticated server context determines workspace ownership. Model arguments and client-supplied tenant IDs are not authoritative.
- **Evidence before claims:** sourced, measured, inferred, synthetic and unavailable values must remain distinguishable.
- **Human accountability:** prospect identity, external sends, spend, contracts and publishing follow explicit policy and approval paths.
- **Honest delivery states:** provider acceptance means submitted, not delivered. A configuration flag does not prove that an integration works.
- **No silent financial assumptions:** calculations use recorded inputs and return unavailable when the underlying evidence is insufficient.
- **Incremental architecture:** HAL remains a modular monolith while its HTTP boundary, orchestration and persistence are extracted in stages. This is not a completed microservice rewrite.

## Architecture

| Location | Responsibility |
|---|---|
| `src/App.tsx`, `src/components/` | React application and workspace UI. |
| `server.ts`, `src/app/` | Express API composition, HTTP boundary, request context, health, errors, CORS and shutdown. The root server remains a large integration/composition surface. |
| `src/db/` | PostgreSQL/Drizzle repositories and schema, encryption, structured ledger and legacy JSON compatibility. |
| `src/services/` | AI providers, MCP dispatch, territory search, website inspection and communications providers. |
| `src/orchestration/` | Typed capabilities, workflow definitions, approvals, HTTP routes and worker runtime. |
| `src/siteBuilder/` | Typed site-builder skills, pipeline, rendering, truth checks and a version-bound publishing contract. The new publishing contract is currently disabled and its route is not mounted. |
| `scripts/` | Enterprise inventory, migration and worker entrypoints. |
| `tests/` | Unit, integration, database, security, orchestration and browser-level regression coverage. |

### Persistence

PostgreSQL through Drizzle is the intended production system of record and is authoritative for several active domains, including leads, work and communications records. Legacy JSON-backed code remains in the repository for compatibility, imports and some older paths. Do not describe HAL as fully PostgreSQL-only or claim that every domain has completed migration.

The inspected Render web service is on the Free plan and has no persistent disk configured. Local JSON files must therefore not be treated as durable production storage across restarts. See [Database persistence audit](docs/DATABASE_PERSISTENCE_AUDIT.md) for the domain-by-domain migration evidence.

## Local development

### Requirements

- Bun 1.4.4 for dependency installation and package scripts.
- A supported Node.js runtime for the Express server and build output.
- PostgreSQL for database-backed workflows and integration tests.
- Environment values appropriate to the features being tested. Start from `.env.example`; it contains blank placeholders, not working credentials.

### Install and run

```bash
git clone https://github.com/isaJrKai/Hal-Argumentatio.git
cd Hal-Argumentatio
bun install --frozen-lockfile
cp .env.example .env
# Add only the local credentials required for the workflows you intend to test.
bun run dev
```

### Verification commands

```bash
bun run lint
bun run test
bun run test:ci
bun run test:db
bun run test:communications
bun run test:security
bun run test:orchestration
bun run test:architecture
bun run build
```

`test:ci` runs the TypeScript check and Vitest suite. The additional commands exercise database, communications, security, orchestration and composition-specific checks. Tests that need PostgreSQL require a dedicated test database. Automated tests must not send messages to real recipients or mutate production data.

## Production and release status

- **Production URL:** https://halbiz-full-application.onrender.com
- **Render service:** `halbiz-full-application`
- **Observed deployment branch:** `build/enterprise-orchestration`
- **Observed live commit:** `834e4cda14102fa0e69447f76e94cae9f9e7dd80`
- **Observed deploy:** live on 11 December 2026; Render reports automatic deployment disabled.
- **Verification:** GitHub Actions CI run 2129 passed for the same commit. This verifies that workflow run, not every external provider or business operation.

Release truth matters: the Render service metadata inspected on 12 December 2026 points to `build/enterprise-orchestration`, while PR #124 remains a draft against `main`. The PR description states that it is not a production release, but the Render service is configured to run that branch. Do not infer production state from the PR's draft label or from the default branch. Resolve this source-of-truth discrepancy before changing the production branch or merging the rebuild.

Two operational limits were visible during the same inspection:

- The scheduled Communications Outbox Worker workflow completed with a notice and did not call the application because the GitHub Actions `HAL_APP_URL` variable and `HAL_COMMUNICATIONS_WORKER_SECRET` secret were empty. The code exists, but scheduled outbox dispatch is not currently proven to be running.
- The latest scheduled TimesFM batch failed because the configured forecast database contained no contractor territories. Do not describe scheduled forecasts as operationally validated until the data source and a successful run are verified.

No production deployment, migration, provider send, environment change or database write was performed for this documentation update. See [Current product and operations](docs/CURRENT_PRODUCT_AND_OPERATIONS.md) for the detailed status and release notes.

## Documentation

Start with [the documentation index](docs/README.md). The index identifies current operating guidance, architecture references and dated audit snapshots so old workstream notes are not mistaken for today's release status.