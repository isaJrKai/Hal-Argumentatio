# Site Builder Verification — Step 5: Truth Check

## Scope

Adds `skill.quality.truth_check` as the hard gate between generated copy and quality review. It returns a result per section and only lists failed section IDs for regeneration.

## Checks

- Business name, trade, services, service areas and contact details must match the supplied business profile.
- Licence and insurance claims require matching profile fields plus verified proof assets.
- Google rating and review-count claims require exact profile values and matching verified Google-source proof data.
- Review text requires a matching verified review asset.
- Years-in-business and guarantee claims need matching case-study evidence; otherwise the claim fails.
- Price claims fail until a verified pricing source exists in the content model.
- Awards, press, certifications and case studies require matching verified proof assets and evidence URLs.
- Copy scanning catches common unannotated licence, insurance, rating, review-count, years, business-metric, guarantee, price, phone and service-area claims.
- Failed sections are returned in `regenerateSectionIds`; passing sections are not regenerated.

## Tests

- `bun run lint`
- `bunx vitest run tests/unit/site-builder-truth-check.test.ts`
- `bun run build`

## Boundaries

This checker is not yet wired into rendering or the publish path. No page can be published by this step. Publishing remains disabled until all media, performance, accessibility, SEO and legal gates are implemented and attached to a stored quality report.
