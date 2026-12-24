# HAL AI provider verification matrix

**Updated:** 2026-12-14  
**Scope:** Gemini, NVIDIA Nemotron, OpenAI, Anthropic, provider routing, credentials, diagnostics and observability.  
**Status:** Runtime adapters and test coverage are not the same as production connectivity. Only a live provider probe can verify a saved credential.

## Provider matrix

| Provider | Runtime adapter | Request protocol | Model selection | Credential ownership | Verification |
|---|---|---|---|---|---|
| Google Gemini | Implemented in `src/lib/gemini.ts` using `@google/genai` | Google GenAI `models.generateContent`; API key auth; registered HAL tool calls | Current code uses `gemini-3.8-flash` | Deployment `GEMINI_API_KEY` fallback or encrypted tenant `gemini` key | Manual authenticated System Health live probe |
| NVIDIA Nemotron | Implemented in `src/services/nemotron.ts` | OpenAI-compatible NVIDIA NIM Chat Completions; Bearer auth; registered HAL tool calls | Adapter candidate list in source | Deployment `NVIDIA_API_KEY` | Manual authenticated System Health live probe |
| Anthropic | Implemented in `src/services/anthropic.ts` | Native Anthropic Messages API; bounded registered HAL tool loop | `HAL_ANTHROPIC_MODEL` or adapter default `claude-haiku-5-5` | Encrypted tenant `anthropic` key | Manual authenticated System Health live probe |
| OpenAI | Implemented in `src/services/openai.ts` and connected to HAL chat | `POST https://api.openai.com/v1/chat/completions`; tenant Bearer key; bounded registered HAL tool loop | Required deployment setting `HAL_OPENAI_MODEL`; no model ID is hard-coded | Encrypted tenant `openai` key | Manual authenticated System Health live probe; both tenant key and model setting are required |

A model name being accepted by the adapter is not proof that the account has access to it. The deployment must choose a currently supported model identifier, and a live probe must succeed before the provider is treated as verified.

## Runtime behavior

- Chat provider selection is in the Intelligence panel. The selected provider is sent with the authenticated chat request.
- Tenant credentials are read by the server-side connector credential repository; no decrypted secret is returned to the browser.
- Gemini, Anthropic and OpenAI receive only the tools supplied by the active HAL capability registry. The server callback owns tenant identity and invokes the existing dispatcher.
- Nemotron remains deployment-key based. It is not represented as a tenant-owned credential.
- Once a tool has run, an adapter does not fall through to another model after a transport failure. This prevents a second model from repeating an action whose first result may already have been committed.
- OpenAI is unavailable until both the tenant's `openai` credential and deployment `HAL_OPENAI_MODEL` are configured. The System Health endpoint reports `model_not_configured` when the credential exists but the model setting is absent.

## Deployment configuration

Set the following in the protected deployment environment, never in Git, browser code, logs or support messages.

### Provider selection and model
- `HAL_OPENAI_MODEL`: required model identifier used by the OpenAI adapter. Choose a model enabled for the OpenAI project and appropriate to Chat Completions with function tools.
- `HAL_ACTIVE_AI`: optional default provider preference (`gemini`, `anthropic`, `openai`, `nemotron`, or `dual`). Workspace chat selection can override the default for an individual request.

### Deployment-level provider credentials
- `GEMINI_API_KEY`: optional deployment fallback for Gemini. A tenant Gemini key takes precedence when supplied to the tenant-aware chat and territory paths.
- `NVIDIA_API_KEY`: deployment-level key used by Nemotron.
- Anthropic and OpenAI credentials are tenant-owned and stored in the encrypted connector vault; do not add a global secret as a substitute for the tenant value.

### Encryption and persistence
- `LEAD_ENCRYPTION_KEY_B64`: base64-encoded 32-byte key. AES-256-GCM uses it for connector credentials and supported PII fields. Keep it stable for decryption; rotate only with a deliberate re-encryption migration and backup.
- PostgreSQL connection settings documented in `ENVIRONMENT_AND_CREDENTIAL_OWNERSHIP.md` must remain available to the application.

## Credential ownership and security

- Connector credentials are persisted in PostgreSQL `connector_credentials`, scoped by `contractor_id` and service.
- Secret values are encrypted server-side through the dedicated AES-256-GCM encryption module.
- The connector read API returns configured flags, not secret values.
- The OpenAI, Anthropic and Gemini tenant keys are passed only to server-side provider adapters. Keys are not sent to the client or included in probe responses.
- The OpenAI adapter takes its model name from deployment configuration, not from model arguments or user-supplied tool calls.
- Tenant identity and authorized tool execution are supplied by the authenticated application server. A model cannot choose a tenant or elevate its own permissions.
- Production encryption fails closed when `LEAD_ENCRYPTION_KEY_B64` is absent or invalid. Development/test fallback behavior is not a production configuration.

## Diagnostics semantics

The authenticated `POST /api/system/diagnostics/ai-providers` endpoint runs explicit billable probes. It is restricted to workspace administrators and rate-limited. It probes Gemini, Nemotron, Anthropic and OpenAI when each provider is configured. OpenAI is tested only when a tenant key and `HAL_OPENAI_MODEL` are both present.

The result states are:
- `not_configured`: no usable credential/model configuration exists; no provider request is made.
- `verified`: a real provider response contains the exact health marker.
- `failed`: the request failed, timed out or returned an unexpected response.
- `overall: verified`: every configured provider in that scan passed. Any configured provider failure makes the overall status `degraded`.

The UI distinguishes stored credentials, complete configuration and verified live inference. A configured key alone is never considered healthy.

**Production acceptance:** an administrator must manually run **Run Diagnostics Scan** in System Health. CI proves the adapter and application code can be built and tested; it does not prove the production account has valid keys, model access, quota or network connectivity.

## Known follow-up work

- Add normalized provider usage records (provider, model, tenant, request ID, input/output tokens, cost estimate and latency).
- Standardize provider error classification and safe request attribution.
- Expand live integration probes beyond model providers to Maps, email, SMS, ads, document and CRM connectors.
- Verify that production environment has `HAL_OPENAI_MODEL` configured and run an admin diagnostics scan before advertising OpenAI as live-verified.

## Automated coverage

- `tests/unit/openai-adapter.test.ts` covers tenant-key handoff, configured model use, server-supplied tool execution, receipt delivery, no-retry behavior after a tool has executed, and missing-model fail-closed behavior.
- `tests/unit/anthropic-adapter.test.ts` covers the Anthropic Messages adapter and bounded tool execution.
- `tests/security/ai-provider-diagnostics.test.ts` protects admin-only probing, response secrecy, provider coverage and the manual-only diagnostics trigger.
- `tests/unit/territory-search-tenant-credentials.test.ts` covers tenant Gemini and Maps key isolation in territory discovery.

## Acceptance checklist

- [x] Tenant credentials remain server-side and tenant-scoped.
- [x] Gemini tenant credentials are consumed by chat and territory discovery.
- [x] Anthropic has a tenant-scoped chat adapter and live probe.
- [x] OpenAI has a tenant-scoped Chat Completions adapter, registered tool calling, health probe and operator selector.
- [x] OpenAI requires `HAL_OPENAI_MODEL`; it does not guess or claim an unspecified model.
- [x] Nemotron is identified as deployment-key based.
- [x] Provider diagnostics expose status and latency only, not keys or raw model output.
- [ ] Confirm `HAL_OPENAI_MODEL` in the production deployment and run the live diagnostics scan.
- [ ] Add normalized durable token/usage accounting.
