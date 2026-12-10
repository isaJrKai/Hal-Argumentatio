# Residual risks

1. The live baseline screenshots cover unauthenticated review mode. Authenticated proposal, landing-page publication and prospect-eligibility flows have isolated E2E fixtures; not every operational workflow has an authenticated browser fixture.
2. Existing feature panels are grouped into six outcome-led workspaces and use shared chrome. Deeper internal consolidation inside some campaign and asset editors may still need follow-up after operator review.
3. First-party API calls use an explicit shared helper rather than global fetch interception. Third-party fetches pass through unchanged.
4. The completed CI run passed axe scans on all six workspace entry routes with zero critical/serious violations, the 200%-zoom-equivalent reflow check, and the phone/tablet/desktop viewport matrix. Real Android/iOS keyboards and complete authenticated tenant-isolation browser coverage remain outside this UI verification.
5. Review mode is presentation-only and must never be used with real business records.
6. Visual evidence is screenshot plus overflow/navigation assertions, not automated pixel-diff scoring.
7. Render is configured for manual deployment. The production release must be explicitly triggered after merge and verified against the exact merged commit and live service response.

Verified by GitHub Actions run 48641277158 on commit 86939e78f565047165194a5b71ff8adcffe27908.