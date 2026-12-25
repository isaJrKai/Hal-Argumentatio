# Site Builder Verification — Step 2: BuilderSkill Framework and Tier 3 Sections

## Scope

Adds the versioned skill system used by the HAL home-service builder:

- Generic `BuilderSkill<I,O>` contract with Zod input/output schemas.
- Stable skill IDs and integer versions.
- A registry that rejects duplicate ID/version pairs and any skill that enables `mayStateFacts`.
- One acceptance runner that validates the workspace/profile/proof context, required profile inputs, Zod output and deterministic acceptance checks.
- Typed missing-profile errors so the next intake step can render owner prompts rather than fill gaps with guesses.
- Explicit profile-token binding after skill acceptance.
- A composed draft pipeline for the full Tier 3 section catalogue.
- A compatibility adapter that feeds the governed section draft into HAL's existing `LandingPageConfig` and HTML renderer.

## Tier 3 catalogue

1. `skill.section.hero.home_service`
2. `skill.section.services_grid`
3. `skill.section.service_detail`
4. `skill.section.service_area`
5. `skill.section.trust_bar`
6. `skill.section.reviews`
7. `skill.section.about`
8. `skill.section.guarantee`
9. `skill.section.faq`
10. `skill.section.booking`
11. `skill.section.service_footprint`
12. `skill.section.cta_band`
13. `skill.section.footer`

## Enforced rules

- Every registered skill declares `mayStateFacts: false`; the catalogue test asserts this for every registered version.
- A skill returns copy templates, profile identifiers or proof-asset identifiers. Business facts are injected only by the explicit binding stage.
- Every profile and proof asset passed to a skill must carry the same workspace ID as the request.
- Required profile fields are checked before execution; missing values produce a typed `MISSING_PROFILE_FIELDS` error containing the exact gap list.
- A trust licence badge requires both a profile licence number and a verified licence proof asset.
- An insured badge requires `insured = true` and a verified insurance proof asset.
- Aggregate rating/review counts require a verified source asset whose rating and count match the profile.
- Individual testimonials require a verified review asset, text, reviewer identity and a valid star value.
- Guarantee copy is the exact profile token; a missing guarantee produces an owner prompt and no section.
- FAQ questions are drafted as `needs_input`; answers remain null until the business supplies them.
- Service-area pages can only reference indexes in the confirmed profile service-area list.
- CTAs use the profile phone or the real on-page `#lead-form` anchor.
- The existing renderer adapter removes demo-template claims, pricing, reviews, proof, guarantees and hero stock imagery before rendering a governed preview.

## Existing generation integration

`renderHomeServiceSkillPreview` uses the existing trade template, `applyVerifiedBusinessDetails`, and `generateLandingPageHtml`. The template contributes visual structure only. All displayed service names, contact data, trust assets, service areas and guarantee content are drawn from the verified builder profile/evidence context.

This is preview generation only. It does not write a site version, deploy a site, or enable a publishing endpoint.

## Tests

- `bunx vitest run tests/unit/site-builder-skills.test.ts`
- `bun run lint`
- `bun run test:unit`
- `bun run build`

The tests cover registry completeness/version selection, the `mayStateFacts` invariant, missing profile fields, cross-workspace rejection, proof filtering, rating matching, token binding, service-area validation, guarantee omission, acceptance-check failures, renderer integration and removal of demonstration claims.

## Not included

Tier 1 intake/proof audit, Tier 2 sitemap/internal links/navigation, Gate A, truth checking/Gate B, media processing/Gate C, quality gates/Lighthouse/axe/Playwright budgets, structured-data validation, website publishing, deployment, rollback or observation are later steps. No production database migration or deployment is part of this PR.
