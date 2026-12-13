# HAL AI Provider Verification Matrix

**Updated:** 12 December 2026  
**Source revision:** `834e4cda14102fa0e69447f76e94cae9f9e7dd80`  
**Runtime:** Render service `halbiz-full-application` on `build/enterprise-orchestration`

This matrix describes the code and credential boundaries found in the current deployed branch. It does not imply that a provider key is present in production or that a live provider call has succeeded.

## Provider matrix

| Provider or runtime | Code path and current use | Credential path | Status boundary |
|---|---|---|---|
| Anthropic Claude | `src/services/anthropic.ts`; native Messages API adapter with bounded HAL tool-use rounds. The primary chat selector can choose `anthropic`. | Tenant-scoped Anthropic credential is passed by the authenticated server path. | Adapter and selection path exist. Live production health, latency and account availability must be confirmed with a real diagnostic/conversation. |
| Google Gemini | `src/lib/gemini.ts`; Google GenAI SDK. Also the required provider for grounded search. | Current documented inference path reads deployment `GEMINI_API_KEY`; an explicit server-supplied override is supported in the adapter. Saving a Gemini key in Settings alone does not prove the inference path is using that saved value. | Adapter and chat selection exist. Provider diagnostics can test a real deployment-level key. Grounded search cannot silently switch to a different provider. |
| NVIDIA Nemotron | `src/services/nemotron.ts`; OpenAI-compatible NVIDIA NIM chat completions with tool calling. Uses one current fast Nemotron model per request; failures return to HAL's provider router rather than probing retired candidates. | Deployment-level `NVIDIA_API_KEY`. | Adapter and chat selection exist. Current model ID: `nvidia/nemotron-3.5-bolt-e4b`. A configured key is not proof of successful NIM access; run a controlled provider diagnostic. |
| Gemini + Nemotron dual | `src/lib/chatProviderSelection.ts` supports `dual` only when both are configured. | Both Gemini and NVIDIA deployment credentials. | Selection is available; a dual selection is not a guarantee that both providers will succeed on every request. |
| Nous Hermes Agent runtime | `src/services/nousHermesGateway.ts`; separate `/v1/chat/completions` integration with tenant-scoped memory/session headers. | `HERMES_AGENT_URL` and `HERMES_AGENT_API_KEY`. | Separate optional runtime integration. Do not confuse this with the HAL provider-neutral MCP adapter or with OpenRouter-hosted Hermes models. Live availability is not established by configuration. |
| OpenAI | No active inference adapter is present in the current chat provider selector. | A saved connector credential, if present, is not consumed by an OpenAI inference adapter. | Not supported as an active HAL chat provider in this branch. Do not promise OpenAI inference after saving a key. |
| OpenRouter | A separate legacy helper exists in `src/services/openrouter.ts`; it is not a member of the primary `ChatProvider` selection union. | `OPENROUTER_API_KEY` or legacy `OPENROUTER_KEY`. | Do not describe this helper as part of the default shared provider-selection surface without tracing the calling route and verifying it. |

## Primary chat selection

`resolveChatProvider` in `src/lib/chatProviderSelection.ts` resolves the requested provider against server-verified availability. The selectable values are `anthropic`, `gemini`, `nemotron` and `dual`.

- Grounded search requires Gemini. If Gemini is not configured, the request fails with an actionable error rather than quietly returning ungrounded search.
- When a requested provider is unavailable, the selector may fall back to another configured supported provider. The caller must preserve the actual provider/model attribution.
- A selected provider still depends on account permissions, quota, endpoint reachability and model availability.

`HAL_ACTIVE_AI` is an optional inference preference for Gemini/Nemotron paths. A preference variable is not a health check.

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
- The current Gemini and Nemotron inference paths still rely on deployment-level values. A saved tenant key is not proof that inference consumes it.
- Anthropic chat consumes a tenant-scoped key supplied to its adapter.
- `LEAD_ENCRYPTION_KEY_B64` must remain stable for data encrypted under it. Rotate only with a backup and a planned re-encryption migration.
- Never commit `.env`, copy production secrets into `.env.example`, expose provider values in browser bundles, or log authorization headers and raw keys.

See [Environment and Credential Ownership](ENVIRONMENT_AND_CREDENTIAL_OWNERSHIP.md) for the deployment/tenant boundary and the variables documented by the repository.

## Diagnostics and verification

The authenticated admin-only AI provider diagnostics endpoint performs a billable live-inference probe for Gemini and Nemotron. It does not establish health for Anthropic, OpenAI, OpenRouter or Nous Hermes.

Use these states precisely:

- `not_configured`: no eligible credential is available; no provider request is made.
- `configured`: a credential is present in the relevant server configuration or tenant vault.
- `verified`: a real provider request returned the expected diagnostic marker.
- `failed` or `degraded`: the request failed, timed out or did not return the expected response.
- **Operational:** requires a successful end-to-end business workflow, not merely a provider diagnostic.

No production diagnostics result for all providers was established during the 12 December 2026 repository/deployment inspection. Therefore this matrix records implemented adapters and credential boundaries, not a claim that every provider is currently live.

## Acceptance checklist

- [ ] Admin performs the Gemini/Nemotron diagnostic against the intended production service and records timestamp, status and latency.
- [ ] Anthropic receives a controlled authenticated chat/tool-use test using the tenant credential path.
- [ ] Nous Hermes is tested only if its endpoint and API key are intentionally configured; verify tenant/conversation isolation.
- [ ] Verify that each fallback reports the actual successful provider and model.
- [ ] Verify missing keys, quota exhaustion, timeout and malformed responses fail safely.
- [ ] Confirm raw provider credentials never appear in API responses, browser storage, logs or audit payloads.
- [ ] Keep OpenAI marked unsupported until a real inference adapter and full test coverage are implemented.