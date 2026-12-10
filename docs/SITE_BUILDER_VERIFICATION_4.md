# Site Builder Verification — Step 4: Sitemap, Links and Navigation

## Scope

Adds Tier 2 architecture skills:

- `skill.arch.sitemap` — creates home, service-index, per-service, per-confirmed-area, about, reviews, contact/booking and legal page candidates.
- `skill.arch.internal_links` — builds the link graph connecting the home page, services, areas, about, reviews, contact and legal pages.
- `skill.arch.navigation` — emits a header with at most seven links, footer groups and breadcrumbs.
- `skill.quality.architecture_gate_a` — verifies three-click reachability from Home, no orphan pages, known link targets and unique primary keywords.

## Rules

- Service pages are generated only from `profile.services`.
- Area pages are generated only from `profile.serviceAreas`; the builder does not infer neighbouring coverage.
- Stored route slugs are relative paths compatible with the content model; canonical paths include the leading slash.
- The home page is the root of the graph.
- Duplicate primary keywords, orphans, broken links, unreachable pages and pages deeper than three clicks fail Gate A.
- Header navigation never exceeds seven entries.

## Tests

- `bun run lint`
- `bunx vitest run tests/unit/site-builder-architecture.test.ts`
- `bun run build`

## Not included

No rendering, quality approval, publish, deployment, rollback or live provider interaction is enabled by this step.
