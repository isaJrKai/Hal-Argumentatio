# Residual risks

1. Authenticated workflows require valid test users and tenant fixtures; production's public sign-in page cannot validate those screens.
2. Existing feature panels are grouped into six outcome-led workspaces and use shared chrome. Deeper internal workflow consolidation inside campaign and asset editors may still need follow-up after authenticated browser review.
3. First-party API calls use an explicit typed helper rather than global fetch interception. Third-party fetches pass through unchanged.
4. Axe, 200% zoom, real mobile keyboard and authenticated tenant-isolation browser checks are not evidenced here.
5. Review mode is presentation-only and must never be used with real business records.
6. Render manual deploys are not automatic; production must be explicitly triggered and verified.
