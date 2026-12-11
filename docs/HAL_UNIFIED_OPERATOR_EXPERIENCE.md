# HAL Unified Operator Experience — Implementation Charter

Status: active workstream; planning and architecture baseline. This document does not claim product implementation or deployment.

## Product outcome

HAL should save operator time by accepting outcomes in one natural-language workspace, coordinating the right capabilities and models behind the scenes, executing only within explicit permissions, and reporting verified results. Users should not need to understand HAL's internal AI roster, tool catalogue, or workflow engine.

## Product rules

1. One primary HAL conversation. Do not expose separate chat destinations for individual agents, models, or skills.
2. Contextual AI is embedded where work happens. Email drafting belongs in the email composer; landing-page generation and editing belongs in the page workspace. These surfaces call the same HAL orchestration and conversation services, carrying their local context. They must not create parallel chat products.
3. Model identity is an implementation detail by default. The router selects an available model using task capability, configured credentials, policy, cost/latency limits, and fallback rules. An advanced settings view may expose model choice for users who explicitly want it.
4. Never pretend a model ran. If no eligible provider is configured, explain which provider capability is missing and direct the user to Settings. Do not expose or request secrets in chat; provider keys are saved through secure settings flows and remain server-side, encrypted and tenant-scoped.
5. Preserve conversation continuity across global chat and contextual AI surfaces. Contextual actions may attach selected lead, campaign, email, page, document, or workflow records to the same conversation model.
6. One work centre shows queued, running, waiting-for-approval, completed, failed and needs-attention work. Do not create a separate task panel for every agent.
7. Autonomy is permissioned. Research and preparation may run within policy; sending, publishing, spending, deleting, or other external/high-impact effects require explicit approval or narrowly scoped prior authorization.
8. Every consequential action produces a durable, tenant-scoped receipt with inputs, selected capability/provider, policy decision, approvals, result, and verification evidence.
9. n8n is an optional execution/integration adapter, not HAL's product UI or source of business truth. Evaluate its Sustainable Use License/commercial terms before customer-configurable workflow use. Keep HAL's native orchestration, tenant policy and audit ledger authoritative.
10. Do not delete existing panels, routes, skills, or data stores until their dependencies, usage, migrations and replacement coverage are proven.

## Existing baseline and known constraints

- Repository: isaJrKai/Hal-Argumentatio.
- Existing simplicity specification records 61 top-level TSX panels and an eight-destination primary navigation proposal. The current redesign is incomplete; a navigation pass is not a finished visual redesign.
- Existing chat component: src/components/ChatBotPanel.tsx. It already supports projects, conversations, message history and optional grounding. Reuse and audit this before introducing a replacement.
- Existing app shell: src/App.tsx. Preserve deep links, role gates, tenant boundaries and existing contextual workflows while reducing visible destinations.
- Existing SettingsPanel is large and already owns workspace configuration. Provider/key management should be consolidated into a clear provider section, not another AI destination.
- The current README documents that some legacy domains still use process-local JSON state. Durable background autonomy must not depend on process-local state.
- Existing automation communications constraints remain: no outbound customer messaging during this upgrade without explicit approval; WhatsApp outbound must not be represented as live where it is not configured and verified.
- Existing PR #123 is the communications-hardening / first simplicity slice. Do not duplicate its work or silently merge unrelated changes into it.

## Workstreams

### A. Unified product experience
- Inventory every primary route, specialist panel, chat entry point, AI button, composer and contextual assistant.
- Define one primary conversation surface and one work centre.
- Reduce navigation to outcome-oriented workspaces; expose specialist tools progressively and by role.
- Add contextual AI entry points to email and landing pages using the same conversation/orchestration backend.
- Replace dashboard filler or synthetic metrics with persisted, evidence-backed work and outcomes.
- Audit desktop, tablet and mobile layouts and every visible interaction.

### B. Model and capability control plane
- Inventory providers, models, keys, task capabilities, costs, rate limits, and current fallbacks.
- Create/strengthen a provider-agnostic model router with capability matching and explicit availability.
- Route ordinary chat, email, landing pages, research and structured tasks without exposing model names by default.
- Provide clear missing-key / quota / provider-unavailable states and Settings deep links.
- Keep credentials encrypted, server-side and tenant-scoped. Never log or return secret values.
- Allow optional advanced model selection without making it the normal user experience.

### C. Durable workflow autonomy and n8n
- Reconcile the current workflow runtime, tool registry, skill registry, outbox and persistent job stores.
- Establish a single versioned capability/skill contract: input schema, output schema, permissions, tenant scope, idempotency, timeout, retry policy, evidence and human-approval requirements.
- Use n8n selectively for integrations or workflow patterns only after licensing and deployment/security review.
- Make PostgreSQL-backed job state authoritative; add recoverable workers, leases, idempotency, bounded retries, dead-letter/manual-review handling and reconciliation.
- Keep external effects behind policy gates and approval inbox.

## Delivery sequence and acceptance gates

1. **Baseline audit:** current mainline, open PRs/branches, app routes, all chat entry points, provider settings and routing, skill/tool registries, workflow persistence, tests and deployment configuration. Produce a capability map; identify duplicate and missing work.
2. **Conversation foundation:** consolidate to one chat experience; verify conversation persistence, streaming/error states, attachments/context references, tenant isolation and responsive behaviour.
3. **Model routing and credentials:** route by task and provider availability; verify missing-key, invalid-key, quota, timeout and fallback behaviour without fabricated success.
4. **Contextual AI:** email and landing-page actions call the shared HAL conversation/orchestration service with scoped context; no parallel chat histories or model-specific interfaces.
5. **Work centre and autonomy:** one durable queue and approval inbox; recoverable execution and evidence receipts; explicit action boundaries.
6. **n8n integration decision:** document licensing, operational architecture, secret boundaries, tenancy and cost; implement only a narrow, tested adapter where it improves HAL.
7. **Product simplification and verification:** responsive UX, accessible interactions, no dead buttons, no fake metrics, security/tenant isolation, regression and production smoke tests.

## Release gates

- No destructive component or route deletion before dependency mapping and regression coverage.
- No production deployment based only on source inspection or a green build; verify the actual production service and critical user journeys.
- No outbound customer messages, campaign sends, publishing, payments, destructive operations or other external effects as part of tests.
- Report implementation, tests, merge and live deployment as separate states. Never describe a plan or branch as a completed feature.
- Measure time-to-outcome, manual steps avoided, approval interruptions, successful completion, rework and failure rate.

## Immediate first implementation target

Complete the baseline audit and map the existing ChatBotPanel, App shell, Settings provider controls, AI provider/router services, contextual email/landing-page AI actions, workflow/skill registries, and existing open PRs. Then implement the smallest shared conversation/router slice on top of existing services rather than replacing them wholesale.
