# Visual regression evidence

The CI browser workflow captures the pre-upgrade live production UI before the PR is deployed, using the pinned production baseline service, and captures the PR build from its local test server.

- Baseline screenshots: `audit/ui/BASELINE_SCREENSHOTS/`
- After screenshots: `audit/ui/AFTER_SCREENSHOTS/`
- Verified artifact: `hal-ui-visual-evidence-48641277158` (14-day retention)

The successful run covered 320, 360, 390, 430, 768, 1024, 1280 and 1440 CSS-pixel widths for Home, plus phone and desktop captures for each of the six workspace entry routes. Each capture checks document/body horizontal overflow before recording the screenshot. URL history navigation was also verified.

This is a screenshot evidence set with layout assertions; it is not a pixel-diff score. Pixel-level comparison and visual sign-off remain separate review tasks.

Verified by GitHub Actions run 48641277158 on commit 86939e78f565047165194a5b71ff8adcffe27908.