# HAL frontend baseline

- Source revision: `89770b244897e315257c9664dbf862c8e415cf4e` (the currently live production baseline before this upgrade).
- Target branch: `build/enterprise-orchestration`.
- Production URL: https://halbiz-full-application.onrender.com
- Frontend: React/Vite; authenticated app assembled in `src/App.tsx`.
- Existing capabilities retained: prospects, pipeline, territory map, outreach, campaigns, landing/form/email/document/contract/report panels, client delivery, queue/history, scheduling, integrations, financials, insights, team and settings.
- Existing UI primitives retained under `src/components/ui/`.
- Confirmed baseline issues: high-density navigation, dual CSS authorities, micro typography utility classes, no URL-backed workspace state, and global `window.fetch` interception in both entry and app shell.
- Authentication note: the production public unauthenticated surface is sign-in. Authenticated screens are tested using isolated registration/tenant fixtures in CI, not production customer credentials. Review mode is presentation-only and must not be used with real customer data.
- The CI browser suite captures the live pre-upgrade production baseline from the URL above while the service is still on the pinned revision. It saves Home at all target widths and each of the six workspace routes at phone and desktop widths under `audit/ui/BASELINE_SCREENSHOTS/`.
