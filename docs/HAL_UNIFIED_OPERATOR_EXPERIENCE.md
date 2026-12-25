# HAL Unified Operator Experience

## Deployment baseline

The production service `halbiz-full-application` deploys from `build/enterprise-orchestration`, not the repository default branch `main`. This work is based directly on the deployed branch so it preserves the newer production code and its audited dependency lockfile.

## Product goal

HAL should let an operator describe the outcome in one central assistant conversation. Email and landing-page editors may contribute their current work as context, but they do not create separate assistant products or trigger external actions.

## Implemented in this release slice

- Keeps the existing single `HAL assistant` navigation destination.
- Removes the second `Ask HAL` conversation tab from Business Intelligence and defaults that workspace to Forecasts.
- Removes the browser's hardcoded `activeAi: 'dual'` selection. Provider resolution happens server-side.
- Adds contextual `Ask HAL` actions to Email Designer and Landing Page Studio. The editor sends bounded current context to the same conversation. Suggestions do not send email or publish a page.
- Waits for the chat workspace history bootstrap before consuming a contextual request, and guards against sending the same request twice.
- Adds an explicit provider-selection function and tests for configured providers, fallback behavior, missing credentials, and grounded search. Grounding is only selected when a Gemini credential is available.
- Retains tenant credential resolution on the authenticated server and never sends provider secrets to the browser.

## Provider selection contract

1. Grounded search requires a configured Gemini credential; otherwise the request returns an actionable configuration error.
2. A provider explicitly requested by the server is used only when its credentials are available.
3. A configured alternate provider is selected when the requested provider is unavailable.
4. Unpinned requests prefer Gemini, then Nemotron, then tenant-configured Anthropic.
5. If Anthropic fails, HAL falls back to another configured Gemini or Nemotron provider; it does not claim an Anthropic response succeeded.

## Safety boundaries

- Contextual editor actions prepare suggestions only.
- No campaign or customer messages are sent.
- No landing page is published.
- No payments, deletes, or other consequential external actions are executed by this integration.
- Existing tool permissions, tenant scoping, and approval workflows remain authoritative.

## Explicitly not completed by this slice

This does not claim to be the finished capability-aware router, nor does it complete quota/health-aware routing, provider onboarding UX, structured editor apply-back, one unified durable work centre, or n8n integration. Those remain separate workstreams and must be verified before being described as complete.

## Release gates

- CI and production dependency audit must pass on the production-based branch.
- Browser workflows must pass.
- The PR must be merged into `build/enterprise-orchestration`.
- Render deployment must be triggered manually because auto-deploy is disabled.
- Confirm `/api/ready` and the live application after deploy.
- Keep all external sends and publishing disabled during verification.
