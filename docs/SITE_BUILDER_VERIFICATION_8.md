# Site Builder Verification — Step 8: Static Rendering and Structured Data

## Scope

Adds deterministic static HTML/CSS rendering for the typed site/page/section tree.

- Escapes all text, attributes and JSON-LD to prevent markup/script injection.
- Requires explicit HTTPS site origin and emits absolute canonical URLs.
- Requires the section-scoped truth check and stored passing quality report before rendering.
- Requires every section to belong to the current workspace and have state `ready`.
- Requires the hero/H1 first so the primary conversion action is available above the fold.
- Renders typed service, area, trust, review, about, booking, FAQ and footer sections.
- Renders only verified proof assets from the same workspace.
- Generates LocalBusiness, Service, FAQPage and BreadcrumbList JSON-LD from profile/page data.
- Emits aggregate rating only when verified Google proof exactly matches the profile rating/count.
- Renders responsive WebP srcsets from tenant-owned media manifests; validates storage keys, variants and 180 KB image budget.
- Core HTML and CTA require no JavaScript.

## Tests

- `bun run lint`
- `bunx vitest run tests/unit/site-builder-renderer.test.ts`
- `bun run build`

## Boundaries

Returns HTML/CSS artifacts only. No storage writes, deployment, publishing or production route is included.
