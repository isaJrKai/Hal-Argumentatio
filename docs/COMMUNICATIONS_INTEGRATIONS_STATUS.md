# HAL Communications and Connected Applications — Current Status

**Updated:** 12 December 2026  
**Source revision:** `834e4cda14102fa0e69447f76e94cae9f9e7dd80`  
**Production service:** `halbiz-full-application`

This document separates code availability, provider configuration, workflow triggers and confirmed external outcomes. A green unit test or workflow status does not establish a real message was sent or delivered.

**Current branch reconciliation (2026-12-14):** The authenticated `GET /api/outreach/bridges/status` route now derives Twilio and WhatsApp readiness from the exact tenant-owned sender/phone-number mappings plus their required webhook settings. It reports `configured_unverified` only when the complete code-side prerequisites are present. It does not prove a provider-console webhook subscription or successful live delivery. The Settings credential list no longer offers the obsolete single-field Twilio token input; Twilio account credentials and sender configuration belong in structured Communications setup.

## Executive status

| Channel / integration | Implementation in current branch | Current operational boundary |
|---|---|---|
| Resend email | Server-side adapter, encrypted tenant-scoped PostgreSQL outbox, provider idempotency, signed event reconciliation, retry/dead-letter worker, consent and quiet-hours policy. | Live sender/provider acceptance still requires controlled external verification. The default branch `main` has a 30-minute cron, but the deployed `build/enterprise-orchestration` workflow is manual-dispatch only. The last scheduled run (#109 from `main`) exited before calling the app because `HAL_APP_URL` and `HAL_COMMUNICATIONS_WORKER_SECRET` were empty. |
| Twilio SMS | Tenant sender registration, E.164 validation, encrypted opt-in evidence, fail-closed consent gate, Twilio send adapter, signed inbound opt-out and status callbacks, tenant-scoped outbox processing. | Provider credentials, sender ownership, exact callback registration and live opt-in/send/delivery/STOP acceptance are not verified. |
| WhatsApp inbound | Meta webhook verification and HMAC signature validation, phone-number-ID-to-workspace mapping, encrypted inbound event storage and deduplication. | Real Meta account/webhook acceptance and a tenant-facing inbox/reply flow remain unverified. Unknown phone-number mappings fail closed. |
| WhatsApp outbound | No live outbound sender is registered. | Unavailable. Composer/simulation must not be described as live WhatsApp dispatch. |
| Google Drive | Browser-authorized Google Workspace OAuth and Drive operation helpers exist. | Requires Firebase/Google Cloud configuration, Drive scope approval and controlled browser/provider verification. |
| Google Calendar | Read-only event listing helper exists. | Requires OAuth and read-scope acceptance. Event create/update is not implemented in the inspected helper. |
| Gmail | Gmail API send helper exists and is scoped to the signed-in Google user. | Requires OAuth and Gmail-send scope acceptance plus a controlled live send test. Provider/API submission is not recipient delivery confirmation. |

## 1. Resend email and outbox

The Resend adapter validates sender/recipient/message inputs, uses server-held credentials, supports a stable idempotency key and requires a provider message ID before returning `submitted`. It does not return `delivered` merely because the provider accepted a request.

The PostgreSQL communications outbox stores tenant ownership, encrypted recipient/content values, status, attempt metadata, idempotency key and provider message ID. The worker:

- Claims due work atomically using `FOR UPDATE SKIP LOCKED`.
- Processes supported Resend email and Twilio SMS provider/channel pairs only.
- Applies the current consent and quiet-hours decisions before contacting a provider.
- Uses bounded retry/backoff and terminal failure/dead-letter states where safe.
- Treats ambiguous or stale provider outcomes as reconciliation work instead of blindly resending.
- Records provider acceptance separately from webhook-confirmed delivery states.

`POST /api/webhooks/resend` verifies the Svix signature over the original raw request body, deduplicates provider events and reconciles matching provider message IDs.

### Branch triggers and observed invocation

The latest inspected Communications Outbox Worker run (#109), on 11 December 2026 at 19:18 UTC, was a genuine `schedule` event from default branch `main`. It concluded `success` but did **not** call the application. Its log showed empty GitHub Actions values for `HAL_APP_URL` and `HAL_COMMUNICATIONS_WORKER_SECRET`; the workflow emitted a notice and exited before `curl`. The Render service, however, is configured to deploy `build/enterprise-orchestration`, whose corresponding workflow file contains only `workflow_dispatch` and no cron schedule.

Therefore:

- A 30-minute schedule exists on default branch `main`; it currently performs a successful no-op when the URL/secret are missing.
- The deployed `build/enterprise-orchestration` branch contains only a manual `workflow_dispatch` trigger, so its workflow is not the source of that cron schedule.
- The buyer-readiness PR changes the enterprise-branch workflow to fail visibly when invoked without configuration; it does not, by itself, update the `main` schedule.
- The observed workflow result is not evidence that an outbox batch was claimed.
- No message submission or delivery should be inferred from that green workflow result.
- Configure the canonical HTTPS `HAL_APP_URL` GitHub Actions variable and a strong `HAL_COMMUNICATIONS_WORKER_SECRET` GitHub Actions secret, and configure the same secret on the Render application. Run a consented test and verify the signed provider callback. Then reconcile the workflow triggers on `main` and `build/enterprise-orchestration` so the scheduled workflow and deployed application share one controlled release path. Do not place secret values in Git or this document.
- After configuration, run a controlled test with a consenting test recipient, inspect the worker response and outbox states, and confirm the signed provider event.

## 2. Twilio SMS

The branch includes a tenant-aware Twilio integration path:

- A workspace can register a sender after the server verifies that the E.164 number is owned by that workspace's Twilio account.
- A send requires current consent evidence and the channel/policy checks. Missing or unavailable consent checks fail closed.
- The inbound webhook validates Twilio's request signature and processes STOP/STOPALL/UNSUBSCRIBE/CANCEL/END/QUIT opt-out keywords.
- Signed status callbacks reconcile provider outcomes to the tenant-owned outbox row.
- Quiet-hours and workspace timezone policy can defer a message instead of sending at an unsuitable time.
- A provider submission response is `submitted`, not `delivered`. Delivery requires a valid status callback.

The consent evidence is an operator-recorded attestation and note; HAL cannot independently prove that the recipient consented. Operators must obtain lawful consent through the stated source before recording opt-in.

### Required live acceptance

1. Configure a tenant-owned Twilio Account SID, auth token and E.164 sender number.
2. Register the sender through the authenticated sender-registration route.
3. Configure the exact canonical HTTPS inbound and status callback URLs in Twilio.
4. Record valid consent for a controlled test recipient and confirm the consent policy accepts it.
5. Submit one test SMS and verify the outbox changes to the provider-submitted state.
6. Verify the signed delivery/undelivered callback updates the same tenant-owned outbox record.
7. Send STOP from the test recipient and confirm further sends are suppressed.

No production recipient acceptance test was established by this repository review.

## 3. WhatsApp

Signed inbound events are resolved through a unique, verified WhatsApp phone-number-ID-to-workspace mapping. The route verifies Meta's signature, rejects unknown mappings, encrypts sender/message data and deduplicates provider message IDs.

Still outstanding:

- Verify the production Meta Business app, phone number, token, app secret and webhook subscription.
- Complete a signed inbound test against a real Meta test number and confirm exactly one intended workspace receives the event.
- Build/verify the tenant inbox and reply workflow. Persisting an inbound event is not the same as surfacing an operational conversation to the tenant.
- Keep outbound WhatsApp disabled. No live outbound sender is implemented in this branch.

## 4. Google Workspace

Google Workspace currently uses a browser Firebase Google OAuth flow. The inspected helper requests Drive, read-only Calendar and Gmail-send permissions. Access tokens are cached in browser session storage and cleared on logout/expiry.

- Drive helper operations include search/list and file/folder operations where the requested scopes allow them.
- Calendar helper lists upcoming events; it does not create or update events.
- Gmail helper submits an email through the Gmail API using the signed-in user's authorization.

These are user-authorized browser OAuth calls, not centrally managed server-side OAuth connections for each HAL workspace. Firebase configuration, Google API enablement, consent-screen scopes and real browser acceptance remain to be verified. A returned Gmail message ID is not proof of inbox delivery.

## 5. Operational configuration checklist

Keep values in protected provider/hosting settings; record only the fact that the variable is configured.

| System | Required configuration or acceptance |
|---|---|
| Render application | `RESEND_API_KEY`, `HAL_SENDER_EMAIL`, `RESEND_WEBHOOK_SECRET`, canonical `APP_URL`, `HAL_COMMUNICATIONS_WORKER_SECRET`, Meta webhook secrets, Twilio callback URLs and tenant encryption key as required by enabled paths. |
| GitHub Actions worker | `HAL_APP_URL` variable and matching `HAL_COMMUNICATIONS_WORKER_SECRET` secret. Both must be present before the workflow can call the application. |
| Resend | Verified sender/domain, webhook registered for the supported event types, matching webhook secret and a real delivered/bounced/complained event test. |
| Twilio | Workspace-owned account credentials, verified sender number, canonical inbound/status callbacks, valid test-recipient opt-in, send and STOP test. |
| Meta | WhatsApp Business app, approved phone number, access token, app secret, webhook subscription and verified tenant mapping. |
| Firebase / Google Cloud | Correct Firebase project and auth domain, enabled Drive/Calendar/Gmail APIs, consent screen and required scopes, successful browser sign-in and controlled API calls. |

Do not copy secret values into README files, audit reports, issue descriptions or chat messages.

## 6. Safe delivery language

- `configured` means a required value is present in the expected configuration path.
- `verified` means a real provider operation or signed callback was observed and checked.
- `submitted` means the provider accepted a request and returned its identifier.
- `delivered` requires provider delivery evidence reconciled to the correct outbox record.
- `suppressed` or `deferred` means HAL intentionally did not contact the provider because consent, policy or quiet hours prevented it.
- `failed`, `dead_letter` or `manual_reconciliation` must remain visible as distinct outcomes.

Never present a simulation, UI success toast, queued outbox row or successful scheduled workflow as proof of message delivery.