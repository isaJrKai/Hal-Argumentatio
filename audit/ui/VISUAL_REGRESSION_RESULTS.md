# Visual regression evidence

The CI browser workflow captures the pre-upgrade live production UI before the PR is deployed, using the pinned production baseline service, and captures the PR build from its local test server.

- Baseline screenshots: `audit/ui/BASELINE_SCREENSHOTS/`
- After screenshots: `audit/ui/AFTER_SCREENSHOTS/`
- Artifact: `hal-ui-visual-evidence-<run_id>` (14-day retention)

The captured matrix covers 320, 360, 390, 430, 768, 1024, 1280 and 1440 CSS-pixel widths for Home, plus phone and desktop captures for each of the six workspace entry routes. Each capture checks document/body horizontal overflow before recording the screenshot.

This is a screenshot evidence set with layout assertions; it is not a pixel-diff score. Pixel-level comparison and visual sign-off remain separate review tasks.
