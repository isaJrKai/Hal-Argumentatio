# Enterprise Automation Verification Record

Status: implementation work in progress on `fix/enterprise-automation-orchestration`. This record is intentionally not a release certificate.

## Source and release boundary

- Repository: `isaJrKai/Hal-Argumentatio`
- Base commit inspected: `fad1630336d81b80892c09579d23cdfaa0b1e7e2`
- Working branch: `fix/enterprise-automation-orchestration`
- Production service: `halbiz-full-application`
- Production branch: `main`
- Production auto-deploy: enabled for pushes to `main`
- Pull-request previews: disabled on the inspected Render service
- Direct merge to `main`: prohibited by the supplied execution plan. A PR and CI evidence are required first.

## Implemented in this branch

- Explicit sender registry: Resend/email and Twilio/SMS only. WhatsApp outbound is excluded until an actual outbound adapter and provider acceptance tests exist.
- Shared consent gate checks contractor channel enablement, lead-level opt-in and recipient-level opt-out.
- Recipient hashes use HMAC with `COMMUNICATIONS_HASH_SECRET`, falling back to a key derived from the existing `LEAD_ENCRYPTION_KEY_B64`; legacy SHA-256 phone opt-outs are still checked.
- Worker checks consent before every provider call and defers messages during configured quiet hours.
- Provider failures are classified as temporary, permanent, configuration or uncertain. Ambiguous outcomes are not automatically resent.
- Old `processing` rows are moved to `requires_manual_reconciliation` rather than left silently stuck or automatically duplicated.
- Unsupported provider/channel rows are terminally failed and counted.
- Additive bootstrap DDL adds the supporting contractor, outbox, opt-out and worker-heartbeat fields.
- Manual email/SMS dispatch uses the shared consent gate, checks the workspace quiet-hours window, and creates an outbox record before contacting a provider; a general lead/channel consent endpoint is added. Manual dispatch still calls the provider synchronously from the authenticated route rather than queueing exclusively for the worker; this remains an architectural deviation for follow-up.
- Twilio sender registration enables SMS for that workspace only after ownership verification. The bridge-status endpoint, manual-send route and worker dispatcher all require the workspace SMS policy, verified sender ownership, and both HTTPS status and inbound STOP/opt-out callbacks before live SMS dispatch.
- CI is switched to the existing npm lockfile path and focused communications checks are added.
- An authenticated administrator automation-health endpoint and Admin Console queue/worker view are added.
- Workspace timezone, quiet-hours, Sunday and channel-enable settings have authenticated API/UI controls.
- The scheduled GitHub Actions dispatch interval is five minutes; the endpoint updates a worker heartbeat after a successful run.

## Known limitations and required verification

- **Production JSON persistence remains a release blocker.** `src/db/db.ts` still reads `data/db.json` at startup when present and writes it from `save()`. `HAL_STRUCTURED_LEDGER_POSTGRES_ENABLED` only affects legacy ledger initialization; it is not a PostgreSQL-only storage mode and does not stop JSON writes. The affected legacy domains have not been fully migrated, backfilled, row-count reconciled, or given a verified backup/rollback. Do not enable a production JSON prohibition or claim durable PostgreSQL-only persistence until that migration is complete.
- The current WhatsApp implementation is inbound-only; WhatsApp outbound remains disabled and must not be represented as available.
- The current sequence endpoints store and retrieve sequence definitions; a production sequence-enrolment execution path was not found in the inspected server routes. Any future enrolment path must call the shared gate before creating a send.
- The current reconciliation strategy deliberately marks stale, ambiguous provider outcomes for human review. It does not claim an automatic provider lookup by Resend idempotency key.
- PostgreSQL bootstrap DDL has been added but has not yet been observed running against the production database.
- SMS requires a verified Twilio sender and explicit lead consent. Email requires explicit lead/channel consent.
- Quiet-hours timezone defaults to UTC until the workspace is configured with its local IANA timezone.
- A five-minute GitHub Actions schedule is not a continuously running worker supervisor. The workflow must have repository variable `HAL_APP_URL` and repository secret `HAL_COMMUNICATIONS_WORKER_SECRET`; the Render service must also have a matching `HAL_COMMUNICATIONS_WORKER_SECRET`. The currently inspected Render environment variable names did not include that worker secret or the Twilio status callback URL. Scheduled dispatch therefore must be treated as disabled until the owner provisions matching configuration.
- Render production deploys only from `main`; pull-request previews are disabled. The remediation branch will not automatically become production.
- Production provider keys, delivery callbacks and real recipient delivery are not verified by unit tests.
- No live production send is permitted as part of automated tests.

## Verification commands

Run in CI and record exact outcomes:

```bash
npm ci
npm run lint
npm run test
npm run test:automation
npm run test:communications
npm run test:db
npm run test:security
npm run build
npm audit --omit=dev --audit-level=high
```

## Rollout and rollback

1. Review the branch diff and required CI checks.
2. Apply/verify the additive PostgreSQL bootstrap changes with the production database owner.
3. Confirm the scheduled worker secret and `HAL_APP_URL` configuration without exposing secret values.
4. Keep SMS disabled until a workspace verifies a Twilio sender and records channel-specific opt-in evidence.
5. Confirm quiet-hours timezone and window for each test workspace.
6. Run test sends only with controlled test recipients and verified consent; inspect outbox, provider dashboard and delivery callback.
7. Enable broader traffic only after an operator approves the acceptance evidence.
8. On failure, disable the communications worker, preserve queued/outbox rows, do not blindly reset processing rows, inspect provider status, and resume only after reconciliation.

A successful CI run or a healthy HTTP liveness endpoint is not proof of provider delivery, data durability, consent compliance or complete production acceptance.


## Current verification outcome

The implementation and frontend navigation checkpoint are committed on the dedicated branch. A pull request and GitHub Actions execution are still required. No local `npm ci`, lint, Vitest, build, Playwright or production database migration was executed in this session. Do not interpret the existence of test files or this document as a passing CI result.

Production was not modified. The existing live Render deployment remains on the previously observed `main` commit until an explicit release decision is made after CI and production schema/provider configuration verification.
