# Site Builder Verification — Step 1: Content Model and Legacy Import

## Scope

Adds the PostgreSQL content model for the HAL home-service website builder:

- `business_profiles` — the workspace's source of business facts.
- `proof_assets` — evidence that remains unverified until explicitly checked.
- `sites` and immutable `site_versions`.
- `pages` and typed `sections`.
- `media_assets`.
- `site_deployments` with verification required before a deployment may be called live.

Adds a one-way importer for the existing `hermes_lab_artifacts` landing-page format. The existing storage shape is `tool_id = 'landing_page'`, `content.pageConfig`, and `content.renderedOutput`. The importer records the source artifact ID, contractor/workspace, original update time, saved version hash and rendered-output digest.

## Safety rules

- Every builder row carries `workspace_id`; composite foreign keys prevent cross-workspace parent/child references.
- Imported pages are always drafts. Imported sections start in `needs_input`.
- Imported trust badges and reviews become `verified = false` proof assets with `source = 'imported'`.
- Legacy display name, trade, city, phone, service cards and service-area copy are preserved in the immutable source snapshot only. They are not promoted into verified business facts; the imported profile starts with the owner-confirmed legal name and blank trade/location, contact, service and coverage fields.
- Licence, insurance, rating, review count, years and guarantee remain null until supplied and verified.
- Import requires the owner-confirmed legal business name. It does not infer legal identity from display copy.
- A source artifact can be imported once. The source row is not modified or deleted.
- A version cannot be published without an approval bound to its content hash and a quality report with `allPassed = true`.
- A deployment cannot be marked live without an HTTPS URL and verification timestamp.

## Source

- Base: `7d5d314bd06aede6192797282643089ae757cbda`
- Branch: `build/site-builder`
- Migration: `20261210_006_site_builder_content_model`

## Tests

- `bun run lint`
- `bunx vitest run tests/db/site-builder-migration.test.ts`
- `bunx vitest run tests/db/orchestration-migrations.test.ts`
- `bun run build`

CI evidence is attached to the pull request. No production migration or live database operation is part of this step.

## Not included

BuilderSkill framework, intake skills, architecture skills, truth-check/quality gates, rendering, approval UI, publishing or rollback execution are separate steps. This branch does not enable a publish route.
