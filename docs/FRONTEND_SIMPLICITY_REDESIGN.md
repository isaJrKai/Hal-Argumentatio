# HAL Frontend Simplicity Redesign — Scope and Acceptance Standard

Status: in progress on `fix/enterprise-automation-orchestration`. The first navigation consolidation is committed; full visual redesign, complete interaction inventory and browser acceptance remain open. No destructive component deletion is authorised before dependency mapping and regression coverage.

## Product direction

HAL should feel like one calm business workspace, not a catalogue of AI modules. The operator should immediately understand what needs attention, what can be done next, and whether HAL actually completed the action.

The design follows these rules:

1. One user need, one obvious place.
2. Progressive disclosure: routine work first; technical configuration and internal machinery only when requested.
3. A visible action must have a real result, a clear in-progress state, or a truthful disabled reason.
4. Empty states should guide the next useful business action, not advertise unused capabilities.
5. No invented metrics, fake activity, simulated provider delivery or decorative telemetry presented as operational truth.
6. Preserve the existing authentication, tenant scoping, encrypted data paths and accessibility behaviour.
7. Keep the UI restrained, readable and responsive. Remove decorative complexity before removing useful capability.

## Verified frontend baseline

- Entry point: `src/main.tsx`.
- Main shell, navigation and panel routing: `src/App.tsx` (about 80 KB at inspection).
- Styles: `src/index.css` and `src/ui-quality-pass.css`.
- Component directory: 61 top-level `.tsx` files, plus nested `landing`, `document-studio`, `icons` and `ui` directories.
- The sidebar currently exposes six groups: Core Workspaces, Operating Intelligence, Client & Field Operations, Marketing & Design Studio, Company Knowledge & Tasks, and Settings & Integrations.
- The mobile drawer repeats the same navigation model.
- The application already lazy-loads most panels and has a shared ErrorBoundary, TopTelemetryBar and RightInspector.

## Current implementation checkpoint

The first implementation pass changes the navigation shell without deleting component files or discarding existing capabilities:

- Eight primary destinations are now visible: Overview, Leads, Campaigns, Outreach, Landing Pages, Money, Insights and Settings.
- Specialist and legacy destinations are grouped behind a collapsible More tools section.
- The duplicate HAL Chat / HAL Copilot entries are replaced by one HAL Assistant destination.
- Existing tab identifiers and panel routing are preserved so deep links and contextual navigation continue to work.
- A source-level regression test checks the eight primary entries, the More tools group, route coverage and hook placement.
- The outreach composer now opens on Email, labels WhatsApp as draft-only, and visibly explains that WhatsApp outbound is unavailable.
- Calendar booking is disabled in the dispatch composer with an explanatory reason because that composer/API does not implement booking.
- Live SMS is offered only when the backend confirms a workspace-enabled Twilio sender, verified sender ownership and HTTPS callbacks. Email uses the backend's live-provider readiness flag.
- The AI draft action now reports non-success responses rather than silently doing nothing.
- A no-op checkbox handler in harvested-lead selection was replaced with a working controlled selection handler.
- A source scan of all 61 top-level `src/components/*.tsx` files found no empty click/change/submit handlers or `href="#"` placeholder links after the repair. This does not replace a rendered browser interaction audit.
- The mobile Playwright suite has been updated to exercise the eight primary destinations and advanced routes through the collapsible More tools section, rather than asserting the retired navigation labels.

This is a navigation simplification and interaction-truthfulness pass, not yet the complete visual redesign. The interface still uses the existing shell, top telemetry bar, right inspector and component styling. No file has been deleted.

Overview remains named Overview rather than Today: the current lead schema does not yet provide the verified next-follow-up scheduling field required to make a due-today queue truthful.

## Remaining frontend implementation

1. Rework the shell typography, spacing, panel hierarchy and responsive layout around the existing design tokens.
2. Inventory every user-visible action, link, form submission, command and menu item; classify it as working, navigation, disabled-with-reason or removable.
3. Add browser-level coverage for the primary user workflows and representative controls in every retained panel.
4. Build a genuine Today view only after persisted follow-up scheduling and ownership rules exist.
5. Consolidate maps, insights, work, outreach and documents one surface at a time while preserving their underlying capabilities.
6. Remove obsolete code only after import, route, test and workflow references are proven absent.
7. Run the full verification matrix and confirm the rendered desktop and mobile application before release.

## Proposed primary navigation

The following eight destinations are a design proposal, not a deletion order:

| Destination | Existing capability to consolidate |
|---|---|
| Today | Overview plus the next-action/work queue; build a real due-work view only after scheduling data exists |
| Leads | Leads, prospect verification and contextual lead actions |
| Campaigns | Campaign creation, capture and campaign performance |
| Outreach | Unified communications, consent, dispatch history and sequences |
| Landing Pages | Landing Page Studio and lead-to-page workflow |
| Money | Financials, invoices and payment records |
| Insights | One evidence-backed view for reports, forecasts and recommendations |
| Settings | Workspace, branding, connected providers and advanced configuration |

Platform administration stays role-gated and separate from the customer workflow. Help and account actions belong in the account menu, not as competing workspaces.

## Consolidation map — preserve capability, simplify entry points

- Maps: evaluate `LeadMap.tsx`, `MapPanel.tsx` and `MapPanelWithProvider.tsx`; retain one implementation and preserve the provider boundary.
- Intelligence: evaluate `NeuralPanel.tsx`, `IntelligencePanel.tsx` and `RevenueIntelligenceView.tsx`; present one trustworthy Insights destination, preserving distinct underlying calculations until a single source of truth is proven.
- Work: evaluate `WorkQueuePanel.tsx`, `WorkLedgerPanel.tsx`, `MissionsPanel.tsx`, `DeliveryHub.tsx` and `LiveOutboxDeliveryBridge.tsx`; expose one work surface while preserving the task ledger and delivery evidence.
- Documents: evaluate `DocumentStudioPanel.tsx`, `ContractsStudioPanel.tsx`, `ContractModal.tsx` and nested document studio components. Keep contract signing and audit evidence intact.
- Outreach: evaluate `LeadsPanel.tsx`, `OutreachQueue.tsx`, `UnifiedCommunicationsHub.tsx` and `CampaignsPanel.tsx`. Do not remove lead-specific or campaign-specific actions merely because they share an entry point.
- Internal tooling: roadmap phases, operating manual, system health, admin console, skills registry and provider diagnostics should be hidden from the ordinary operator workflow, but remain accessible to authorised administrators or support workflows where operationally required.

## First-pass navigation observations

- `HAL Chat` and `HAL Copilot` both map to the same `chat` tab. Remove the duplicate navigation item.
- Several panels are reachable only through nested actions or legacy tab identifiers. They must be mapped before their imports or files are removed.
- `ContractModal` is referenced by `LeadsPanel`; `OutreachQueue` is referenced by `CampaignsPanel`. These are not safe standalone deletions.
- `TopTelemetryBar`, `RightInspector` and `ErrorBoundary` are shared shell infrastructure, not optional screens.
- The current Overview uses persisted lead/campaign/revenue values for core metrics, but there is no `nextFollowUpAt` field in the inspected lead schema. Do not label a static overview “Today’s due follow-ups” until this scheduling capability is implemented and verified.

## Dead-control and interaction audit

Every visible button, link, form, menu item and command-palette action must be inventoried. Classify each as:

- Working: calls a real action and displays its server-confirmed outcome.
- Navigation: opens a real destination.
- Disabled: explains exactly what configuration or permission is missing.
- Remove: obsolete, duplicate or unreachable, with no retained dependency.

Required checks include empty handlers, placeholder URLs, simulated success, endpoint 404/501 responses, missing loading/error states, unhandled promise rejections, form validation, keyboard operation and mobile touch targets. A static source search is not sufficient; use browser-level interaction tests.

## Safe implementation order

1. Build a tab-to-component/import map from `App.tsx` and all references.
2. Inventory every button and actionable control; add or extend Playwright coverage around critical paths.
3. Remove duplicate navigation entries without deleting component code.
4. Introduce the eight-destination shell and contextual actions while preserving old tab aliases during migration.
5. Add the real Today workflow only after next-follow-up scheduling and lead ownership semantics are implemented.
6. Consolidate map, insights, work and outreach surfaces one at a time.
7. Move technical tools under role-gated Advanced/Administration sections.
8. Delete only files proven unreachable by imports, tests, routes and product workflows.
9. Run lint, unit, integration, security and browser tests; verify real API responses in a production-like environment.
10. Deploy only after the final interaction audit passes.

## Acceptance criteria

- An operator can identify the next useful action without opening multiple competing dashboards.
- Primary navigation has no duplicate destination.
- Every visible action has a meaningful verified effect or an honest disabled reason.
- No screen reports provider submission as delivery.
- No fabricated metrics, demo records or placeholder results appear as real customer activity.
- Consent, tenant ownership, encryption, audit records and business state transitions remain enforced.
- Main user flows work on desktop and mobile with keyboard and screen-reader support.
- No component or capability is removed without dependency and regression evidence.


## 10 December 2026 — integrated shell redesign checkpoint

The following visual and navigation changes are implemented on `build/enterprise-orchestration`:

- Sidebar navigation is the sole primary navigation. The legacy second top-row workspace ribbon has been removed so tabs are no longer duplicated in two competing places.
- Global search, notifications, workspace identity and territory selection are consolidated into one compact header.
- The contextual inspector remains closed unless a panel explicitly opens it; it is no longer a permanent third column.
- The sidebar is slightly narrower, its unverified static `v2.0` badge is removed, and workspace content is selectable for copy/paste.
- The dark and light palettes now use restrained forest/neutral surfaces with subdued borders and a low-noise accent. The decorative intelligence scan line is removed.
- The inspector's mock Hermes urgency/weather/pitch/landing actions have been removed. They previously simulated a delay and displayed success text without invoking the real Hermes API. Existing genuine content and property editing remains.
- Regression coverage now checks one navigation surface, honest contextual controls, on-demand inspector visibility and text selection.

This is the first integrated visual-system pass, not a certification that every screen is finished. Remaining release checks include a rendered desktop/mobile walkthrough of primary work paths, keyboard and screen-reader acceptance, responsive review of data-dense panels, and a panel-by-panel action audit. The redesign must continue to consolidate entry points without deleting underlying working business capabilities.
