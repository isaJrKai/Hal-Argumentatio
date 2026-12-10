# Site Builder Verification — Step 3: Intake and Proof Audit

## Scope

Adds Tier 1 intake skills on top of the typed BuilderSkill runtime:

- `skill.intake.interview` — structures exact contractor answers and asks only for missing required fields.
- `skill.intake.trade_classify` — deterministic taxonomy suggestion from explicit wording, always pending owner confirmation.
- `skill.intake.service_extract` — structures only services the contractor lists; no inferred services are added.
- `skill.intake.area_extract` — deduplicates only areas the contractor names; no neighbouring areas are invented.
- `skill.intake.proof_audit` — checks profile trust fields against verified proof assets and produces owner prompts for gaps.

## Hard constraints

- All five skills declare `mayStateFacts: false` and are registered through the shared contract.
- Intake data is returned as a draft with `owner_supplied_pending_confirmation`; it cannot create a verified profile.
- Trade classification is a proposal and cannot be written to the verified profile automatically.
- Service and service-area candidates retain contractor-answer provenance and require confirmation.
- Licence claims require a profile licence number and a verified licence proof asset with evidence.
- Insurance claims require `insured = true` and verified insurance evidence.
- Google rating/review counts require an exact match to verified Google-source values.
- Years-in-business and guarantee claims remain blocked without their respective evidence/confirmation path.
- Intake candidates remain proposals until an authenticated owner explicitly confirms them. The confirmation endpoint writes only the confirmed business profile fields; proof assets remain unverified until separate evidence is reviewed. No publish path or provider side effect is enabled.

## Tests

- `bun run lint`
- `bunx vitest run tests/unit/site-builder-intake.test.ts`
- `bun run build`

## Not included

Sitemap/internal-link architecture, global truth-check, media pipeline, Lighthouse/axe quality gates, renderer, approval, publishing, rollback and observation remain subsequent steps.
