# HAL Provider-Agnostic Capability Execution

**Updated:** 12 December 2026

## Architecture contract

HAL providers supply reasoning. HAL owns tenant identity, business permissions, policy, execution state, work tasks, approval records and receipts. Provider tools are filtered from a shared capability registry, then revalidated by server-side dispatchers. A model cannot select or override the authenticated tenant.

The registry at `src/services/ai/capabilityRegistry.ts` is the provider-visible catalogue. Active capability entries must map to real tools in `src/services/mcp/dispatcher.ts`. A registry entry does not by itself prove that a connected provider key is present or that a business operation succeeded.

## Currently exposed capability groups

- **Workspace context:** bounded read of the authenticated tenant's business activity.
- **Work Queue:** create and inspect tenant-owned work tasks; execute only the existing policy-checked Hermes task path.
- **Financial intelligence:** calculations from recorded tenant financial data and deterministic what-if simulation.
- **Marketing intelligence:** screening of recorded campaign performance for anomaly signals.
- **Operating loop:** read loop context and attach evidence to an authenticated tenant loop.
- **Territory search:** search business candidates by location and niche. Search does not automatically import a prospect or contact it.
- **Website connectivity:** bounded public DNS and pinned HTTP/TLS evidence with explicit limitations.

Provider tool execution always uses the authenticated server callback. Existing dispatcher input validation, tenant ownership checks, task policies, approvals and evidence events remain authoritative.

## Website audit: UI versus AI tool surface

The repository now contains two different levels of website inspection, and they must not be conflated:

### Active authenticated application workflow

`POST /api/audit/website` is used by the authenticated application, including the territory/map prospect workflow. It performs:

- Public DNS and HTTP/TLS reachability checks with address validation and bounded requests.
- Homepage HTML inspection: title, meta description, canonical URL, H1 structure, viewport declaration, document language, robots directives, structured data, links and image alt text.
- Root `robots.txt` and `sitemap.xml` inspection.
- A bounded sample of up to four same-origin sitemap pages, respecting the inspected robots exclusions.
- Google PageSpeed Insights / Lighthouse mobile and desktop requests for performance, SEO, accessibility and best-practices categories, when those measurements are returned.

The route reports exactly which measurements were available. It does not measure search rankings, organic traffic, real-user field metrics, conversions, lead-loss or revenue impact. A failed or rate-limited PageSpeed request is `unavailable`; HAL must not invent replacement scores.

### Provider-visible website tools

The registry exposes only `websites.audit.connectivity` as an active AI tool. `websites.audit.full` remains `planned` and is not given to provider tool calling. This keeps the full HTML/sitemap/PageSpeed workflow inside the bounded application route until its AI-facing executor, policy and tenant-isolation tests are explicitly delivered.

## Landing-page and new site-builder distinction

The existing Landing Page Studio has authenticated generate/save/publish routes. Saved artifacts are tenant-owned; lead-grounded pages require current network/grounding evidence and human confirmation of the business identity. The server renders from validated configuration and binds publication to the saved version hash. Saving a draft is not approval to publish.

A separate typed site-builder engine exists under `src/siteBuilder/`. It provides registered skills, profile/context validation, pipeline and rendering code, truth checks and a version-bound publishing governance contract. The current `WEBSITE_PUBLISH_CAPABILITY` declares:

- `enabledByDefault: false`
- `routeMounted: false`
- `requiresApproval: true`
- `approvalBinding: site_version.content_hash`

Those modules are not proof that the new site-builder publisher is available in the production UI/API. Do not expose it as a live publishing executor until its route, persistence adapter, deployment executor, approval binding and browser/integration acceptance tests are connected.

## Execution lifecycle and safety invariants

A future long-running capability should follow:

`requested → queued → running → awaiting_approval → completed | failed | cancelled`

Every transition must be tenant-scoped and recorded with a correlation ID. Long-running work must use idempotent commands or durable fenced claims. Approval must bind to the exact action and artifact version; modifying the payload invalidates prior approval.

- Tenant identity comes only from authenticated server context.
- Tool schemas may be generated from the registry, but dispatchers revalidate inputs and permissions.
- No arbitrary shell, filesystem, SQL or unrestricted browser capability is exposed to a model.
- External communications, spend, contracts, deletion and publishing remain policy/approval gated.
- External provider acceptance is not delivery. Ambiguous provider outcomes require reconciliation, not blind retry.
- Tool success is reported only after the corresponding execution receipt or provider result has been persisted.
- Planned capabilities are not exposed until their executor and tenant-isolation coverage exist.

## Delivery sequence

1. Maintain the provider-neutral registry and server-owned dispatch boundary.
2. Keep the UI's measured website audit distinct from the provider-visible connectivity tool; add a full audit tool only after a policy-checked executor is ready.
3. Continue migrating legacy Landing Page Studio behaviour into the typed site-builder pipeline without removing the current working draft path.
4. Connect version-bound publishing only after the route, quality evidence, tenant ownership, approval and deployment receipt are all wired and tested.
5. Preserve the same tenant and approval contract for any Nous Hermes agent-runtime integration.

This document describes the capability architecture at the inspected revision. Provider credentials and successful real-world business outcomes require separate verification.