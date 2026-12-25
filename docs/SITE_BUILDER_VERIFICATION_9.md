# Site Builder Verification — Step 9: Approval-Bound Publish Governance

## Scope

Adds a provider-independent publish/rollback orchestration service behind explicit repository, deployer, verifier and audit interfaces.

- `website.publish` is defined as consequential, approval-required and disabled by default; no HTTP route is mounted.
- Approval is bound to the immutable site-version content hash and must match the persisted approver, timestamp, workspace, site and version.
- A stored passing six-gate quality report must contain the same content hash and exactly six passing gates.
- The snapshot is re-hashed before deploy to detect mutation.
- Provider acceptance does not mark a site live. The verifier must confirm HTTPS URL, HTTP 200, structured data validity and the exact deployed content hash.
- Any uncertain provider state becomes `needs_reconciliation`; no automatic replay is attempted.
- Successful publish marks the version/deployment and site pointer live and appends audit events transactionally.
- Rollback requires a previously published immutable version with a current approval bound to its original content hash, then verifies the restored URL before updating the live pointer and appending a rollback audit.

## Safety boundary

No route, provider SDK, live credential, Render/Vercel deployer or production repository adapter is included or enabled. Callers must explicitly supply these interfaces; nothing in this PR deploys a site. The rollback/publish services are tested with in-memory fakes only.

## Tests

- `bun run lint`
- `bunx vitest run tests/unit/site-builder-publish-governance.test.ts`
- `bun run build`
