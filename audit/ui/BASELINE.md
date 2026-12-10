# HAL frontend baseline

- Source revision: `89770b244897e315257c9664dbf862c8e415cf4e` (production branch before this upgrade).
- Target branch: `build/enterprise-orchestration`.
- Production URL: https://halbiz-full-application.onrender.com
- Frontend: React/Vite; authenticated app assembled in `src/App.tsx`.
- Existing capabilities retained: prospects, pipeline, territory map, outreach, campaigns, landing/form/email/document/contract/report panels, client delivery, queue/history, scheduling, integrations, financials, insights, team and settings.
- Existing UI primitives retained under `src/components/ui/`.
- Confirmed baseline issues: dual CSS authorities, micro typography utility classes, phone navigation relying on a drawer, no URL-backed workspace state, and global `window.fetch` interception in both entry and app shell.
- Authentication note: production's public unauthenticated surface is sign-in. Authenticated screens were not available as a safe baseline without credentials. Review mode is unauthenticated and presentation-only; it must not be used with real customer data.
- Baseline screenshots were not captured at the baseline revision. Post-change screenshots are captured by the CI browser suite.
