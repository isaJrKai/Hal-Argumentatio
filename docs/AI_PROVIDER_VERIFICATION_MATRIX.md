# HAL AI Provider Verification Matrix

**Updated:** 13 December 2026  
**Source revision:** `834e4cda14102fa0e69447f76e94cae9f9e7dd80`  
**Runtime:** Render service `halbiz-full-application` on `build/enterprise-orchestration`

This matrix describes the code and credential boundaries found in the current deployed branch. It does not imply that a provider key is present in production or that a live provider call has succeeded.

## Provider matrix

| Provider or runtime | Code path and current use | Credential path | Status boundary |
|---|---|---|---|
| Anthropic Claude | `src/services/anthropic.ts`; native Messages API adapter with bounded HAL tool-use rounds. | Authenticated tenant key overrides deployment `ANTHROPIC_API_KEY`; secrets stay server-side. | Adapter, primary/fallback selection and live diagnostics are wired. Verify the actual workspace/account with System Health. |
| Google Gemini | `src/lib/gemini.ts`; Google GenAI SDK. Also the required provider for grounded search. | Authenticated tenant `gemini` key overrides deployment `GEMINI_API_KEY`. | Adapter, tenant key injection and live diagnostics are wired. Grounded search remains Gemini-only and never silently switches to ungrounded search. |
| NVIDIA Nemotron | `src/services/nemotron.ts`; OpenAI-compatible NVIDIA NIM chat completions with tool calling. Uses one current fast model per request. If NVIDIA's hosted tool function is degraded before any tool runs, HAL retries once as text-only; it never claims tools ran. | Authenticated tenant `nvidia` key overrides deployment `NVIDIA_API_KEY`. | Adapter, tenant key injection and live diagnostics are wired. Current model ID: `nvidia/nemotron-3.5-bolt-e4b`. |
| Gemini + Nemotron dual | `src/lib/chatProviderSelection.ts` supports `dual` only when both providers are configured for the authenticated tenant or deployment. | Tenant keys override deployment defaults independently. | Selection is available; a dual selection is not a guarantee that both providers will succeed on every request. |
| Nous Hermes Agent runtime | `src/services/nousHermesGateway.ts`; separate `/v1/chat/completions` integration with tenant-scoped memory/session headers. | `HERMES_AGENT_URL` and `HERMES_AGENT_API_KEY`. | Separate optional runtime integration. Do not confuse this with the HAL provider-neutral MCP adapter or with OpenRouter-hosted Hermes models. Live availability is not established by configuration. |
| OpenAI | `src/services/openai.ts`; OpenAI Chat Completions adapter with bounded function-calling rounds using the server's tenant-scoped tool executor. Default model is `gpt-6.3-astra`; `HAL_OPENAI_MODEL` can override it. | Authenticated tenant `openai` key overrides deployment `OPENAI_API_KEY`. | Adapter, explicit/automatic selection, server routing and live diagnostics are wired. Model access and account limits still require a real provider check. |
| OpenRouter | A separate legacy helper exists in `src/services/openrouter.ts`; it is not a member of the primary `ChatProvider` selection union. | `OPENROUTER_API_KEY` or legacy `OPENROUTER_KEY`. | Do not describe this helper as part of the default shared provider-selection surface without tracing the calling route and verifying it. |

## Primary chat selection

`resolveChatProvider` in `src/lib/chatProviderSelection.ts` resolves the requested provider against server-verified availability. The selectable values are `anthropic`, `gemini`, `nemotron`, `openai` and `dual`.

- Grounded search requires Gemini. If Gemini is not configured, the request fails with an actionable error rather than quietly returning ungrounded search.
- When a requested provider is unavailable, the selector may fall back to another configured supported provider. The caller must preserve the actual provider/model attribution.
- A selected provider still depends on account permissions, quota, endpoint reachability and model availability.

The authenticated chat request can select Gemini, Nemotron, Anthropic, OpenAI or dual mode. A preference is not a health check; the server falls through to other configured providers when a provider fails.

## Provider-visible HAL tools

`src/services/ai/capabilityRegistry.ts` is the shared catalogue used to filter provider tool definitions. Active tool groups include:

- Bounded read of the authenticated tenant's workspace context.
- Create and inspect tenant-owned work tasks; execute only the existing policy-checked Hermes task path.
- Recorded financial-health analysis and deterministic what-if simulation.
- Analysis of recorded campaign performance.
- Operating-loop context and evidence attachment.
- Territory search that returns candidates and does not automatically import or contact them.
- Public website connectivity checks using bounded DNS and pinned HTTP/TLS evidence.

Provider tools are then executed through `src/services/mcp/dispatcher.ts` with authenticated server callbacks. The model does not supply the tenant ID. The registry does not create permissions: the dispatcher, ownership checks, approval gates and event recording remain authoritative.

The following are deliberately not exposed as active provider tools:

- Full website audit. The authenticated application UI has a fuller `/api/audit/website` workflow, but the `websites.audit.full` registry entry remains `planned`.
- New typed website redesign/revision through the `src/siteBuilder` pipeline.
- New typed website publishing. Its capability contract is disabled by default and declares `routeMounted: false`.
- Arbitrary shell, filesystem, SQL or unrestricted browser execution.

## Credential and secret handling

- Deployment-owned secrets such as database credentials, JWT signing keys, encryption keys, webhook secrets and deployment-level inference keys belong in the hosting provider's protected environment settings.
- Tenant connector secrets are encrypted in PostgreSQL where the relevant connector path supports tenant storage. The read API should return configuration flags, not secret values.
- The authenticated chat route resolves tenant-scoped Gemini, NVIDIA, Anthropic and OpenAI keys from the encrypted vault and passes them directly to their SaaS inference adapters; deployment keys remain defaults.
- The admin-only live diagnostic probes the same tenant-first credential path and returns status/latency/error codes only.
- `LEAD_ENCRYPTION_KEY_B64` must remain stable for data encrypted under it. Rotate only with a backup and a planned re-encryption migration.
- Never commit `.env`, copy production secrets into `.env.example`, expose provider values in browser bundles, or log authorization headers and raw keys.

See [Environment and Credential Ownership](ENVIRONMENT_AND_CREDENTIAL_OWNERSHIP.md) for the deployment/tenant boundary and the variables documented by the repository.

## Diagnostics and verification

The authenticated admin-only AI provider diagnostics endpoint performs billable live-inference probes for configured Gemini, Nemotron, Anthropic and OpenAI credentials. It reports only status, latency and safe error codes; it does not prove a complete business workflow.

Use these states precisely:

- `not_configured`: no eligible credential is available; no provider request is made.
- `configured`: a credential is present in the relevant server configuration or tenant vault.
- `verified`: a real provider request returned the expected diagnostic marker.
- `failed` or `degraded`: the request failed, timed out or did not return the expected response.
- **Operational:** requires a successful end-to-end business workflow, not merely a provider diagnostic.

No production diagnostics result for all providers was established during the 12 December 2026 repository/deployment inspection. Therefore this matrix records implemented adapters and credential boundaries, not a claim that every provider is currently live.

## Acceptance checklist

- [ ] Admin performs the live diagnostic against the intended production workspace and records each provider's status and latency.
- [ ] Confirm each enabled workspace key is tenant-isolated, consumed by the matching SaaS adapter and never returned to the browser.
- [ ] Nous Hermes is tested only if its endpoint and API key are intentionally configured; verify tenant/conversation isolation.
- [ ] Verify that each fallback reports the actual successful provider and model.
- [ ] Verify missing keys, quota exhaustion, timeout and malformed responses fail safely.
- [ ] Confirm raw provider credentials never appear in API responses, browser storage, logs or audit payloads.
- [ ] Verify OpenAI's selected model is enabled for the workspace account and test its tool path with a read-only tool.