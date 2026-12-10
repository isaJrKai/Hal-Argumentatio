# Site Builder Verification — Step 2: Typed Builder Skills

## Scope

Adds the versioned BuilderSkill framework on top of Step 1:

- Zod input/output schemas.
- A registry keyed by stable skill ID and version.
- A deterministic execution runner that validates input, output and acceptance checks.
- Runtime enforcement that `mayStateFacts` is always `false`.
- Workspace/profile/proof context checks before a skill executes.
- Profile-field requirements that fail with a typed error instead of allowing a skill to guess.
- An explicit token-binding stage that injects values from the business profile after skill output has passed.
- Initial Tier 3 section skills for home-service hero, service grid, trust bar, reviews and about.
- A pipeline that composes these into a structured draft; it does not publish or deploy.

## Fact and proof policy

- Skills produce wording/templates and identifiers, not business facts.
- Services can only be sourced from the verified profile's service list.
- The trust-bar skill may select only verified and eligible proof assets; photos and reviews are not converted into badges.
- The review skill selects only verified review proof assets.
- Missing facts return an owner-input condition or stop execution.
- Unsupported or missing tokens fail binding rather than generating plausible values.

## Source

- Parent: `build/site-builder` (Step 1 content model and legacy import)
- Branch: `build/site-builder-skills`
- No merge, deployment, live provider credentials or publish capability is included.

## Tests

- `bun run lint`
- `bunx vitest run tests/unit/site-builder-skills.test.ts`
- `bun run build`

The PostgreSQL content model and legacy-import integration tests are inherited from Step 1 and run in the same pull-request CI.

## Not included

Tier 1 intake/proof audit, Tier 2 sitemap and internal-link architecture, global truth-check, image processing, Lighthouse/axe accessibility gates, SEO/legal gates, renderer integration, payload-bound publish capability, live deploy verification, rollback and Core Web Vitals observation remain subsequent steps. No page can be published by this branch.
