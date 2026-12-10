# Site Builder Verification — Step 6: Media Pipeline

## Scope

Adds a fail-closed home-service media preparation pipeline:

- Validates the actual file signature against the declared JPEG/PNG/WebP MIME type.
- Enforces a 10 MB source upload limit and valid, bounded image dimensions.
- Requires descriptive alt text rather than generic placeholder text.
- Uses an injected trade classifier; a mismatched trade or confidence below 0.85 rejects the image.
- Uses an injected image transformer to create width-correct WebP variants at up to 320, 640, 960 and 1280 pixels.
- Reduces quality through a deterministic set of levels until every variant is at or below 180 KB; otherwise rejects the asset.
- Returns a deterministic tenant-scoped media asset manifest with source and variant hashes.

## Adapter boundary

This repository does not yet bundle a native image encoder or a configured image-classification provider. The pipeline requires explicit transformer and classifier adapters. It does not claim to have transformed or classified an image if those adapters are absent. The step contains no live provider credentials, storage writes or external calls of its own.

## Tests

- `bun run lint`
- `bunx vitest run tests/unit/site-builder-media.test.ts`
- `bun run build`

## Not included

Persistence of the resulting manifest, profile editor integration, background processing, performance/accessibility/SEO/legal quality gates or publishing.
