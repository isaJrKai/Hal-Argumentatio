# Residual risks

1. The live baseline screenshots cover unauthenticated review mode. Authenticated proposals, landing publication and prospect eligibility have separate isolated E2E fixtures; not every operational workflow has an authenticated browser fixture.
2. Existing feature panels are grouped into six outcome-led workspaces and use shared chrome. Deeper internal workflow consolidation inside some campaign and asset editors may still need follow-up after operator review.
3. First-party API calls use an explicit shared helper rather than global fetch interception. Third-party fetches pass through unchanged.
4. Axe and 200%-zoom-equivalent reflow checks are now in CI but results are pending. Real Android/iOS keyboards and complete tenant-isolation browser coverage are not part of this UI run.
5. Review mode is presentation-only and must never be used with real business records.
6. Render manual deploys are not automatic; production must be explicitly triggered and verified against the exact merged commit and health endpoint.
