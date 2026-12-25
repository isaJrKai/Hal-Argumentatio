# HAL Documentation

**Documentation status:** operating and buyer-readiness guidance refreshed 12 December 2026.  
**Current deployment snapshot:** `build/enterprise-orchestration` at `834e4cda14102fa0e69447f76e94cae9f9e7dd80`; docs update merged at `1aaed02352ae0311331cee4e7a808716e7a9d9d4`.

Use the following order when you need to understand HAL. The current product/operations document is the source of truth for what is implemented, what is exposed, what is verified and what is still blocked. Older audit files remain useful as evidence of a particular workstream at a particular revision; they are not automatically the current runtime specification.

## Start here

| Document | Use it for |
|---|---|
| [README](../README.md) | Product summary, architecture, local setup, test commands and production entrypoint. |
| [Current Product and Operations](CURRENT_PRODUCT_AND_OPERATIONS.md) | Canonical cross-cutting capability status, provider boundaries, deployment facts, worker state and release gates. |\n| [Buyer Due Diligence Snapshot](BUYER_DUE_DILIGENCE_2026-12-12.md) | Evidence-backed commercial and technical readiness snapshot, live database counts, feature limits and buyer-safe claims. |
| [Environment and Credential Ownership](ENVIRONMENT_AND_CREDENTIAL_OWNERSHIP.md) | Which secrets belong in hosting configuration, which credentials are tenant-configurable, and what the runtime actually consumes. |

## Product and operator workflows

| Document | Use it for |
|---|---|
| [HAL Operating Layer](HAL_OPERATING_LAYER.md) | End-to-end operating model across prospect, work, client and revenue records. |
| [HAL Unified Operator Experience](HAL_UNIFIED_OPERATOR_EXPERIENCE.md) | Consolidated operator experience and assistant placement. |
| [HAL UX and Interface Standard](HAL_UX_AND_INTERFACE_STANDARD.md) | Frontend interaction, navigation, readable UI and accessibility standards. |
| [Frontend Simplicity Redesign](FRONTEND_SIMPLICITY_REDESIGN.md) | Product simplification direction and navigation decisions. |
| [Global Market Intelligence](GLOBAL_MARKET_INTELLIGENCE.md) | Territory catalogue and discovery model. |
| [Lead Intelligence Map](LEAD_INTELLIGENCE_MAP.md) | Prospect map, evidence and import workflow. |

## Architecture and technical controls

| Document | Use it for |
|---|---|
| [AI Capability Execution Architecture](AI_CAPABILITY_EXECUTION_ARCHITECTURE.md) | Which HAL capabilities are exposed to AI providers and how tool execution is bounded. |
| [Enterprise Architecture Decisions](ENTERPRISE_ARCHITECTURE_DECISIONS.md) | Modular-monolith boundaries, execution model, approvals and event semantics. |
| [Enterprise Baseline](ENTERPRISE_BASELINE.md) | Baseline and incremental rebuild checkpoint for the enterprise branch. |
| [Database Persistence Audit](DATABASE_PERSISTENCE_AUDIT.md) | PostgreSQL domain coverage, legacy JSON references and cutover risks. |
| [Security and Multi-Tenant Audit](SECURITY_MULTI_TENANT_AUDIT.md) | Tenant isolation, authorization, encryption, webhook and application security findings. |
| [System Plumbing Audit](SYSTEM_PLUMBING_AUDIT.md) | Historical route and integration wiring audit. |
| [Structured Ledger Cutover](structured-ledger-cutover.md) | Structured ledger implementation, reconciliation and cutover controls. |

## Integrations and provider operations

| Document | Use it for |
|---|---|
| [AI Provider Verification Matrix](AI_PROVIDER_VERIFICATION_MATRIX.md) | Active inference adapters, credentials, diagnostics and unsupported providers. |
| [Communications Integrations Status](COMMUNICATIONS_INTEGRATIONS_STATUS.md) | Email, SMS, WhatsApp, Google Workspace and outbox operational state. |
| [Connected Apps Operations Audit](HAL_CONNECTED_APPS_OPERATIONS_AUDIT.md) | Credential controls and external account acceptance requirements. |
| [Hermes Execution Audit](HERMES_EXECUTION_AUDIT.md) | Hermes task lifecycle, claims, receipts and tool execution boundaries. |
| [AI Control Plane / Hermes Integration](AI_CONTROL_PLANE_HERMES_INTEGRATION.md) | Agent-runtime integration design and isolation contract. |

## Workstream and historical records

The following documents are dated audit or delivery records. Use them to understand what was found or changed at the named revision; compare their date and branch with [Current Product and Operations](CURRENT_PRODUCT_AND_OPERATIONS.md) before repeating an implementation or release claim.

- [CRM and Finance Workflow Audit](CRM_FINANCE_WORKFLOW_AUDIT.md)
- [Sale Readiness](SALE_READINESS.md) and [Sale Readiness Engineering Log](SALE_READINESS_ENGINEERING_LOG.md)
- [Automation Orchestration Verification](AUTOMATION_ORCHESTRATION_VERIFICATION.md)
- [Site Builder Verification records](SITE_BUILDER_VERIFICATION_1.md) through the numbered reports present in this directory
- [Tool Estate Phase 0](TOOL_ESTATE_PHASE0.md)
- [Phase 6D Outcome Tracking](PHASE_6D_OUTCOME_TRACKING.md)

## Documentation maintenance rules

1. Update `CURRENT_PRODUCT_AND_OPERATIONS.md` whenever an implemented capability, production configuration, provider integration, migration or scheduled workflow materially changes.
2. Keep implementation, configuration, live verification and business outcome as separate status claims.
3. Give every audit its inspected date, branch and revision. Do not silently replace a historical result with a newer state.
4. Do not claim a scheduled workflow ran work merely because its workflow job concluded successfully; inspect whether it actually reached the application and whether it claimed any records.
5. Do not claim all of HAL is PostgreSQL-only while legacy JSON paths remain.
6. Do not call provider acceptance delivery. Use the provider's verified callback or receipt state.
7. Do not call the new site-builder publisher available while its capability declares `enabledByDefault: false` and `routeMounted: false`.