# Tool Estate Phase 0 — Stop the bleeding

- Branch: `build/tool-estate`
- Base production SHA: `75e76733fc7802f28bb5145c9cb8440889504401`
- Scope: remove unsupported capabilities, remove fabricated provider-failure content, and stop plotting fictional coordinates.

## Changes

1. Removed `compliance_screener`, `due_diligence_underwriting`, `jupyter_live_kernel`, and `xurl_engagement` from the built-in registry and removed their implementation files. Requests to these IDs now resolve as missing capabilities at the registry boundary.
2. Added typed `ToolUnavailableError` and replaced all 14 legacy `if (!reportText)` fallback blocks with provider-unavailable failures. The model provider may still provide a drafted response when configured, but an outage or empty response no longer becomes a fabricated report.
3. Replaced the geo-map hash-scatter algorithm and all hardcoded city centres. The current leads table does not persist latitude/longitude, so every lead returns `coords: null` and `locationStatus: 'not_geocoded'`.
4. Added regression tests for removed capabilities, provider-off behaviour, fallback absence, and coordinate honesty.

## Fabricated claims removed

- Compliance: `OFAC SDN List: NO MATCH`; `EU/UN Sanctions Register: NO MATCH`; `PEP Register Hits: NO HITS`; `AML RISK LEVEL: LOW RISK`.
- Underwriting: `Debt-to-service coverage proxy is estimated at 1.45x`; `0 major active lawsuits or outstanding federal tax liens`; `100% clean sentiment score`; `APPROVE WITH CONDITIONS`.
- SEO: fabricated monthly search volumes `480/320/150`, difficulty `45/100`, and referring-domain comparisons.
- Competitors: fabricated `below 4.4` rating averages and `under 15%` posting frequency.
- Outreach: invented `4.5 seconds` mobile speed, `30%` click-back, the hardcoded city `Winnipeg`, and the false `Territory Director, HAL Intelligence Operating Systems` signature.
- Schema: `https://www.example.com`, stock Unsplash imagery, US address country, Winnipeg coordinates, and the `35%` organic exposure claim.
- Review requests: incentivised `$10 bonus per review that mentions their name` language.
- The four removed capability files also contained simulated Jupyter execution success and unsupported social posting claims.
- Geo-map's deterministic hash-derived coordinates and hardcoded Winnipeg fallback have been removed.

## Verification

Commands:
- `bun run lint`
- `bun run test:unit -- tests/unit/skill-phase0-safety.test.ts`
- `bun run test:ci`

Provider-off snapshots are covered by the regression test. Results are pending CI; this document will be updated with the exact run ID and results before promotion.

## Safety notes

No production database migration was run. No provider credentials are read by these tests. No X posting, sanctions checks, underwriting, SMS, WhatsApp, or customer messages are executed.
