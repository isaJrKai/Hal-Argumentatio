HAL Frontend Operating-System Upgrade

Executive summary

HAL’s frontend has substantial capability, but its interface exposes too much of the implementation structure. Users encounter separate panels for prospects, maps, campaigns, communications, landing pages, reports, tasks, AI tools, diagnostics and delivery. The result is a platform that often shows what HAL contains instead of helping the operator finish work.

The current source confirms several causes:

• App.tsx is approximately 1,681 lines and coordinates more than 30 lazy-loaded panels. It has become a page router, session manager, data loader, navigation controller and workspace shell in one file [68].
• index.css defines 10px labels, 10px badges and 11px uppercase buttons, while individual panels use arbitrary sizes such as text-[10.5px]. A later quality stylesheet raises some global sizes, but it cannot reliably override every utility class [80][89][96].
• A previous mobile PR added useful constraints at 320, 360, 390 and 430px, but it deliberately preserved the desktop markup and scoped most mobile changes below 768px. That addresses containment without reorganising dense desktop workflows for a phone [70].
• Campaign work is divided into four internal tabs: communications hub, queue, performance and dispatcher. Those are stages of one job and should not require separate mental models [89].
• Lead discovery, maps, audit reporting, landing-page creation, communications and contracts already exist, but they are spread across separate surfaces [87][88][90].
• Hermes already generates artifacts through durable work tasks, while Landing Page Studio separately handles page generation and editing. These should become one governed creation workflow rather than competing tool surfaces [87][93].
• The public deployment currently exposes only the authentication page without credentials, so authenticated distortion and mobile failures could not be reproduced visually from production. The source-level risks are confirmed; every actual screen still requires browser-based visual verification before release [84].

The upgrade establishes five top-level workspaces:

1. Find: discover, qualify and audit prospects.
2. Engage: prepare, approve and run outreach.
3. Build: create landing pages, reports, forms, emails, proposals and contracts.
4. Deliver: manage client approvals, assets and outcomes.
5. Operate: tasks, schedules, integrations, health, governance and settings.

Each workspace is built around an outcome, not a component inventory.

The implementation should be delivered as nine reviewable pull requests on a protected branch. It must not merge or deploy automatically.

1. Product direction

1.1 The operating principle

HAL should follow:

Choose an outcome
→ select or discover records
→ let HAL recommend the next action
→ review the proposed work
→ approve execution
→ monitor the durable task
→ handle exceptions
→ record the outcome

The interface should not force users to understand:

• which internal module owns an action;
• which AI provider performs it;
• whether something belongs under “Hermes,” “Skills,” “Neural,” “Campaigns” or “Dispatcher”;
• which of several tabs contains the next step.

HAL’s modules remain in the code. They stop defining the user’s navigation.

1.2 “Doing” versus “showing”

Every major workspace must answer four questions:

1. What needs attention now?
2. What does HAL recommend?
3. What can the operator do here?
4. What happened after the action?

A metric without a connected action is secondary.

Examples:

Current presentation	Required operational behaviour
“32 untouched prospects”	Open the 32 prospects, select qualified records and start an approved sequence
“Website performance: 41”	Generate an audit, propose the correct service and create a personalised page
“Campaign reply rate: 3.2%”	Identify the weak step and prepare a reviewed variant
“Connector unavailable”	Show affected workflows, diagnostic evidence and a retry or configuration action
“7 queued tasks”	Open queue with owners, age, retry status and unblock action
“High-value prospect”	Show why, confidence, evidence and the recommended next action

2. Confirmed frontend problems

2.1 Competing typography rules

The base stylesheet defines:

• 10px metric labels;
• 10px general labels;
• 10px badges;
• 11px buttons;
• uppercase transformations and expanded letter spacing [80][95].

ui-quality-pass.css then attempts to correct this globally by increasing labels to 12px, badges to 11px and buttons to 12px [96].

This is fragile because Tailwind utility classes generated on components can have different ordering or specificity. Components also contain arbitrary values such as text-[10.5px], which the generic .badge, .label and element selectors do not necessarily control [89].

User-visible consequences

• words appear compressed or “distorted”;
• uppercase labels become hard to scan;
• long names collide with adjacent controls;
• tab labels wrap unpredictably;
• chips stretch or clip;
• numbers and labels compete for horizontal space;
• browser zoom exposes layouts that appear acceptable at 100%.

Required correction

There must be one typographic source of truth. Remove the correction-layer approach.

No functional component may use text below 12px. Only chart annotations may use 11px, and only when an accessible equivalent is available.

2.2 Arbitrary text sizes and unbounded content

The campaign panel contains hard-coded fractional sizes and dense tooltip copy [89]. The command palette contains long labels, badges, categories and descriptions. Several descriptions use technical language substantially longer than the visible action names [91].

User-controlled fields include:

• company names;
• campaign names;
• city and territory labels;
• email addresses;
• artifact names;
• report titles;
• lead names;
• error messages;
• generated AI text.

These require explicit wrapping and truncation policies. A global min-width: 0 rule is helpful but insufficient [96].

2.3 Desktop architecture compressed onto mobile

The mobile PR improved scroll containment, maps and chat at phone widths [70]. That is necessary but not sufficient.

A phone cannot effectively display:

• desktop side navigation;
• multi-column workspace;
• right inspector;
• top telemetry bar;
• subtab row;
• action toolbar;
• dense data table;

all at once.

Mobile needs different composition using the same data and actions.

2.4 Navigation mirrors the codebase

The command palette reveals the scope of the current navigation:

• Overview;
• Product architecture;
• Territory and learning graph;
• Tasks and operations;
• Forecasts and reports;
• Sales pipeline;
• Campaigns;
• Prospects;
• Files and assets;
• Skills and tools;
• Integrations;
• System health;
• Tasks and schedules;
• Product guide;
• Settings and credentials [91].

This is too many peer destinations. Several are internal or administrative concepts rather than primary user goals.

2.5 Parallel tools overlap

Prospect workflow overlap

LeadsPanel already combines lead records, map discovery, reporting and landing-page entry points [88]. A separate Map workspace duplicates the location context [90].

Outreach workflow overlap

CampaignsPanel contains hub, queue, performance and dispatcher subtabs [89]. UnifiedCommunicationsHub separately handles WhatsApp, email, SMS and calendar [86].

Creation workflow overlap

Landing Page Studio includes generation, editing, responsive preview, SEO, quality gates and version history [87]. Hermes Lab separately offers tools, chat, artifacts and diagnostics, and queues generation through durable tasks [93].

Operations overlap

Tasks, scheduler, system health, integrations, diagnostics and work ledger are separate surfaces even though they are different views of execution state.

3. New information architecture

3.1 Primary navigation

Replace the broad module menu with:

Workspace	Purpose	Primary output
Home	Priorities, exceptions and resumable work	Next action
Find	Discover, qualify and audit prospects	Qualified prospect
Engage	Prepare and execute governed outreach	Conversation or appointment
Build	Create client-facing assets	Approved asset
Deliver	Manage approvals and outcomes	Accepted delivery
Operate	Control tasks, integrations and risk	Healthy execution

Secondary navigation:

• Global search and command palette.
• Notifications and approvals.
• Help.
• Workspace settings.
• Account.

Do not place system health, credentials, model comparison or architecture in primary navigation.

3.2 Home

Home is not a dashboard of decorative metrics. It is an operating queue.

Required sections

1. Needs attention
   • failed communications;
   • consent suppressions;
   • stalled tasks;
   • overdue approvals;
   • disconnected providers;
   • prospects waiting beyond SLA.

2. Continue working
   • last five incomplete workflows;
   • exact previous step;
   • saved state;
   • owner and age.

3. Recommended actions
   • evidence-based;
   • ranked by likely business impact;
   • each recommendation has one action.

4. Today
   • scheduled sends;
   • meetings;
   • tasks;
   • approval deadlines.

5. Outcome summary
   • qualified prospects;
   • conversations;
   • appointments;
   • proposals;
   • won work;
   • cost.

Metrics such as total leads and total campaign spend remain available, but they do not dominate the screen.

4. Combined workflows

4.1 Find: discovery, qualification and audit

Combine:

• Leads;
• Maps;
• technical audit;
• white-label report;
• qualification;
• lead details.

Workflow

Choose territory and trade
→ discover businesses
→ inspect evidence
→ select businesses
→ run qualification or technical audit
→ review score and confidence
→ save qualified prospects
→ send selected records to Engage or Build

Desktop layout

```
┌──────────────── Filters and query ────────────────┐
├──────── Results list ────────┬──── Map/evidence ──┤
│ business cards/table         │ location or detail │
│ multi-select                 │ audit evidence     │
├──────────────────────────────┴────────────────────┤
│ selection action bar                              │
└───────────────────────────────────────────────────┘
```

Mobile layout

• Search and filter button at top.
• Toggle between List and Map.
• Lead detail opens as a full-screen route, not a narrow side panel.
• Selection action bar is fixed above the safe-area inset.
• Map height is capped to approximately 42dvh.
• Prospect list remains independently scrollable.
• Every card exposes one primary action and a menu for secondary actions.

Lead detail actions

• Qualify.
• Run audit.
• Generate outreach brief.
• Create personalised page.
• Add to sequence.
• Create proposal.
• Mark unsuitable.

The interface should not require leaving the prospect context to perform these actions.

4.2 Engage: campaign, sequence and communications

Combine:

• communications hub;
• outreach queue;
• dispatcher;
• campaign performance;
• email designer;
• script generation;
• calendar outcome.

Workflow

Choose audience
→ review consent and channel eligibility
→ choose or generate a sequence
→ personalise
→ preview each channel
→ approve
→ schedule
→ monitor delivery and replies
→ route exceptions
→ record outcome

Required screen sections

1. Audience
2. Sequence
3. Messages
4. Approval
5. Execution
6. Results

These are steps in one workflow, not unrelated subtabs.

Safety controls

Before activation, show:

• selected lead count;
• channel-eligible count;
• suppressed count;
• missing-contact count;
• quiet-hours impact;
• estimated provider cost;
• sequence timing;
• sender identity;
• approval owner.

The activation CTA must say what will happen:

Approve and schedule 42 eligible contacts

not:

Execute

Exception queue

Create one exception queue for:

• provider configuration errors;
• permanent delivery failures;
• retries;
• consent suppressions;
• missing contact details;
• replies needing human review;
• stuck processing rows.

4.3 Build: one asset studio

Combine:

• Hermes tool catalogue;
• Hermes chat;
• Landing Page Studio;
• Email Designer;
• Form Builder;
• White-label reports;
• Document Studio;
• Contracts Studio;
• calculators where their result feeds an asset.

Asset types

• Landing page.
• Audit report.
• Outreach email.
• SMS/WhatsApp script.
• Proposal.
• Contract.
• Form.
• Calculation summary.
• Client presentation.

Workflow

Choose asset type
→ choose prospect/client context
→ generate brief
→ create draft
→ edit visually or by instruction
→ run quality gates
→ request approval
→ export or deliver

Shared studio shell

All asset editors use:

• context panel;
• editor canvas;
• preview;
• version history;
• quality checks;
• approval state;
• export/delivery actions.

Do not maintain separate navigation patterns for every artifact type.

AI relationship

Hermes becomes the assistant inside Build, not a competing destination.

It can:

• generate the first version;
• explain a section;
• rewrite selected content;
• apply brand context;
• propose fixes from quality gates;
• compare versions.

It must not silently publish or send an asset.

4.4 Deliver: client-facing outcomes

Combine:

• client portals;
• delivery hub;
• files and assets;
• approvals;
• proposals and contracts;
• outcome tracking.

Workflow

Select client
→ review deliverables
→ send approval request
→ capture comments
→ revise
→ approve
→ deliver
→ record commercial outcome

A client record should show:

• active prospects and contacts;
• communications;
• generated assets;
• approvals;
• contracts;
• revenue;
• outstanding actions.

4.5 Operate: execution and governance

Combine:

• work queue;
• scheduler;
• work ledger;
• integrations;
• system health;
• diagnostics;
• AI governance;
• settings.

Use views within one operational surface:

• Tasks
• Schedules
• Connections
• Incidents
• Audit
• Settings

System internals such as model routing and provider status belong here.

5. Typography and text-distortion remediation

5.1 Replace dual CSS authority

Remove ui-quality-pass.css after its valid rules are consolidated into index.css and component primitives.

The current pattern of declaring a small visual system and overriding it later is a direct source of inconsistency [80][96].

Create:

```
src/styles/
  tokens.css
  base.css
  utilities.css
  responsive.css
```

main.tsx imports them in one declared order.

5.2 Typography tokens

```css
:root {
  --font-body: "DM Sans", ui-sans-serif, system-ui, sans-serif;
  --font-data: "IBM Plex Mono", ui-monospace, monospace;

  --text-xs: 0.75rem;
  --text-sm: 0.875rem;
  --text-md: 1rem;
  --text-lg: 1.125rem;
  --text-xl: 1.375rem;
  --text-2xl: 1.75rem;

  --leading-tight: 1.2;
  --leading-body: 1.5;
  --leading-relaxed: 1.65;
}
```

Rules:

• Body text: 14px desktop, 16px mobile.
• Labels: minimum 12px.
• Buttons: minimum 13px.
• Inputs: 16px on mobile to prevent iOS zoom.
• Data tables: minimum 13px.
• Chart labels: minimum 11px with accessible summaries.
• No fractional font sizes.
• Uppercase reserved for short status codes of 12 characters or fewer.
• No letter spacing above 0.08em.
• Headings use normal case.

5.3 Wrapping contracts

Create reusable classes:

```css
.text-wrap-safe {
  min-width: 0;
  overflow-wrap: anywhere;
  word-break: normal;
  hyphens: auto;
}

.text-one-line {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.text-two-lines {
  min-width: 0;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.data-token {
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: var(--font-data);
}
```

Usage policy

Content	Policy
Page heading	Wrap fully
Business name in card	Two lines
Business name in detail	Wrap fully
Email/URL/token	Wrap anywhere
Navigation item	One line with full accessible label
Error message	Wrap fully
Generated content	Preserve paragraphs and wrap
Table cell	One line on desktop; full content in detail view
Badge	Shorten source text; never contain a sentence
Button	Maximum two lines only on mobile

5.4 Audit arbitrary size classes

The coding agent must scan all frontend files for:

```
text-[...]
tracking-[...]
uppercase
whitespace-nowrap
truncate
overflow-hidden
min-w-[...]
w-[...px]
h-[...px]
max-h-[...px]
```

Each occurrence must be classified:

• required;
• replaced by primitive;
• desktop-only;
• unsafe and removed.

Produce:

```
audit/ui/TEXT_LAYOUT_INVENTORY.csv
```

Columns:

file,line,class_or_rule,content_type,current_risk,replacement,test

6. Responsive application shell

6.1 Breakpoints

Use content-based layout modes:

Mode	Width	Composition
Phone	320–639px	One column, bottom navigation, full-screen details
Large phone/small tablet	640–767px	One column with wider cards
Tablet	768–1023px	Collapsible rail, one/two columns
Desktop	1024–1439px	Navigation rail, main canvas, optional inspector
Wide desktop	1440px+	Full navigation, main canvas, bounded inspector

6.2 Shell behaviour

Phone

• Bottom navigation: Home, Find, Engage, Build, More.
• Top bar: page title, context action, notifications.
• No persistent right inspector.
• Detail views become routes or full-screen sheets.
• No hover-only controls.
• Sticky actions respect env(safe-area-inset-bottom).
• Use 100dvh, not fixed 100vh.
• Maintain 44px minimum touch targets.
• Horizontal scrolling is allowed only for data visualisation or a deliberately scrollable table wrapper.

Tablet

• Collapsible left rail.
• Inspector appears as a modal sheet.
• Toolbars may wrap into two rows.
• Data tables may switch to cards where fewer than six columns are essential.

Desktop

• Left rail width: 224–256px.
• Main content max width only where reading benefits from it.
• Inspector width: 320–400px.
• Never show inspector if it leaves the main workflow narrower than 720px.

6.3 Mobile tables

Do not solve every table with horizontal scrolling.

Use three strategies:

1. Priority-card conversion for prospects, tasks and campaigns.
2. Column reduction for transactional lists.
3. Horizontal table wrapper only for comparison matrices and logs.

A mobile prospect card contains:

• business;
• location;
• status;
• evidence score;
• next action;
• selection checkbox;
• overflow menu.

7. Frontend component system

Create:

```
src/components/ui/
  AppShell.tsx
  WorkspaceHeader.tsx
  PageTitle.tsx
  ActionBar.tsx
  Button.tsx
  IconButton.tsx
  Input.tsx
  Select.tsx
  Tabs.tsx
  StatusBadge.tsx
  Metric.tsx
  Card.tsx
  DataTable.tsx
  MobileRecordCard.tsx
  EmptyState.tsx
  ErrorState.tsx
  LoadingState.tsx
  Drawer.tsx
  FullScreenSheet.tsx
  ConfirmAction.tsx
  OverflowText.tsx
  Stepper.tsx
  TaskProgress.tsx
```

Every primitive must support:

• keyboard operation;
• accessible names;
• loading;
• disabled;
• focus-visible state;
• long text;
• dark and light themes;
• 320px rendering;
• 200% zoom.

No new visual primitive may be created directly in a feature panel when an approved primitive exists.

8. Application architecture upgrade

8.1 Split App.tsx

App.tsx currently combines too many responsibilities [68].

Target:

```
src/app/
  App.tsx
  AppRouter.tsx
  AuthenticatedShell.tsx
  PublicRoutes.tsx
  WorkspaceRoutes.tsx
  navigation.ts
  routeTypes.ts

src/features/
  home/
  find/
  engage/
  build/
  deliver/
  operate/
```

App.tsx should only compose providers and routing.

8.2 Stop globally replacing window.fetch

main.tsx currently replaces global window.fetch to add the active AI header [94]. This creates hidden request behaviour and makes testing, cancellation and third-party calls harder to reason about.

Create a typed API client:

```ts
export async function apiFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = sessionStore.getToken();
  const activeAi = aiPreferences.getActiveProvider();

  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (activeAi) headers.set('x-active-ai', activeAi);

  return fetch(input, {
    ...init,
    headers,
  });
}
```

Feature services use this client explicitly.

8.3 Feature services

```
src/features/find/find.service.ts
src/features/engage/engage.service.ts
src/features/build/build.service.ts
src/features/deliver/deliver.service.ts
src/features/operate/operate.service.ts
```

Components should not contain repeated authentication-header assembly and raw response parsing.

8.4 URL-addressable state

Important state must be represented in the URL:

```
/find?view=list&city=kampala&trade=plumbing
/find/prospects/:prospectId
/engage/sequences/:sequenceId
/build/assets/:assetId
/operate/tasks/:taskId
```

This enables:

• browser back;
• refresh;
• deep links;
• support handoff;
• resumable work;
• reliable automated tests.

9. Action and task behaviour

Every meaningful operation should use a common action model:

```ts
type ActionState =
  | "idle"
  | "validating"
  | "awaiting_approval"
  | "queued"
  | "running"
  | "succeeded"
  | "partially_succeeded"
  | "failed"
  | "cancelled";
```

A queued action must show:

• action name;
• affected records;
• creator;
• approval state;
• queued time;
• start time;
• progress;
• successful count;
• failed count;
• suppressed count;
• retry action;
• evidence or output.

Do not display a success toast when a durable task was only accepted into the queue. Say:

Audit queued for 12 prospects

Then show completion separately.

10. Language cleanup

Replace internal and inflated terminology with operational language.

Current-style wording	Replace with
Neural mesh	Territory graph
Synaptic dual consensus	Compare model outputs
Cognitive task	Analysis task
High-urgency alpha	High-priority prospect
Exploit missing SSL	Address missing HTTPS
Guarantee first-page rank capture	Improve local search readiness
Asset re-synthesized	Draft updated
Hermes agent is adjusting weights	AI service is temporarily unavailable
Execute dispatcher	Review and schedule
Sensorium ingest	Data sources
Cryptographic guard	Encryption checks
Autonomous learning	Outcome calibration
Product architecture	Workspace structure

The code may retain legacy identifiers temporarily. Visible labels must describe user outcomes.

Never claim guaranteed rankings or outcomes without evidence. The current overview copy includes “guarantee first-page rank capture,” which must be removed [92].

11. Quality gates

11.1 Automated layout tests

Use Playwright at:

320×568
360×640
390×844
430×932
768×1024
1024×768
1280×800
1440×900

Run each in:

• dark theme;
• light theme;
• empty data;
• realistic data;
• hostile long-text fixtures;
• loading;
• partial failure.

11.2 Distortion fixture

Create a fixture containing:

Business:
Kampala Commercial Plumbing, Sanitation & Emergency Drainage Services Limited

Email:
operations-and-emergency-dispatch@kampala-commercial-plumbing.example

Campaign:
December Multi-Territory Emergency Plumbing Re-engagement and Follow-up Sequence

Error:
The communication could not be scheduled because the selected sender identity is not authorised for this workspace.

URL:
https://example.com/a/very/long/path/that/must/not/force/the/workspace/outside/the/viewport

Use it in every list, card, table, sheet, modal, breadcrumb and notification.

11.3 Layout assertions

At every viewport:

• document.documentElement.scrollWidth <= window.innerWidth;
• no clipped focused element;
• no button text collision;
• no modal outside viewport;
• bottom CTA visible above safe area;
• input remains visible when mobile keyboard opens;
• headings do not overlap actions;
• long text does not expand fixed rails;
• chart has an accessible text summary;
• mobile detail pages can return to their list.

11.4 Accessibility

Required:

• axe critical and serious violations: zero;
• WCAG 2.2 AA contrast;
• visible focus;
• skip link;
• semantic heading order;
• labelled icon buttons;
• keyboard-operable drawers and tabs;
• focus restoration after modal close;
• status not communicated by colour alone;
• reduced-motion support;
• 200% browser zoom without loss of function.

11.5 Visual regression

Capture screenshots for:

• Home.
• Find list.
• Find map.
• Prospect detail.
• Engage sequence.
• Engage approval.
• Build editor.
• Build preview.
• Deliver client page.
• Operate tasks.
• Operate incident.
• Command palette.
• Notifications.
• Authentication.

A screenshot update requires explicit review. Do not automatically approve broad pixel changes.

12. Implementation sequence

PR 1: Evidence and visual baseline

Deliver:

• pinned source SHA;
• route and component inventory;
• text-layout inventory;
• screenshots at all target widths;
• confirmed overflow list;
• baseline Playwright results.

No visual redesign in this PR.

PR 2: Typography and primitives

Deliver:

• consolidated CSS;
• removal of dual override authority;
• typography tokens;
• wrapping utilities;
• Button, Input, Tabs, Badge, OverflowText and Sheet primitives;
• long-text regression fixtures.

PR 3: Responsive shell

Deliver:

• phone bottom navigation;
• tablet rail;
• desktop shell;
• mobile full-screen details;
• safe-area and dynamic viewport handling;
• inspector adaptation.

PR 4: New navigation and routes

Deliver:

• Home;
• Find;
• Engage;
• Build;
• Deliver;
• Operate;
• redirects from legacy internal routes;
• URL-addressable records and workflow state.

PR 5: Find workflow

Deliver:

• merged leads and map;
• qualification and audit actions;
• list/map mobile modes;
• bulk selection action bar;
• prospect detail route;
• send-to-Engage and send-to-Build actions.

PR 6: Engage workflow

Deliver:

• audience builder;
• channel eligibility summary;
• sequence editor;
• message preview;
• approval step;
• queue and exception views;
• performance tied to editable sequence steps.

PR 7: Build studio

Deliver:

• shared asset shell;
• Hermes assistant embedded in context;
• landing page, email, report, form, proposal and contract asset types;
• quality gates;
• version history;
• approval and delivery controls.

PR 8: Deliver and Operate

Deliver:

• client-centric delivery record;
• approvals and comments;
• combined tasks, schedules, integrations, incidents and audit views;
• accurate task states;
• retry and resolution actions.

PR 9: Full QA and cleanup

Deliver:

• visual regression suite;
• accessibility suite;
• mobile keyboard tests;
• 200% zoom tests;
• removal of dead navigation;
• removal of arbitrary unsafe typography;
• performance budget;
• final before/after screenshots.

13. Acceptance criteria

The upgrade is accepted only when:

1. No authenticated route produces unintended page-level horizontal scrolling at any required viewport.
2. No functional text renders below 12px.
3. Every long-content fixture remains readable or deliberately truncated with access to the full value.
4. Mobile navigation exposes the five primary workspaces within one tap.
5. A prospect can move from discovery to audit to outreach or asset creation without searching for another module.
6. A campaign can move from audience to approval to execution to result in one workflow.
7. Asset generation, editing, quality review and approval happen in one studio.
8. A queued action is not presented as completed work.
9. Every failed operation has a visible recovery action or an explicit explanation.
10. Every primary action has a loading, success, partial-success and failure state.
11. Axe reports zero critical or serious issues.
12. The frontend works at 200% zoom.
13. Playwright covers 320, 360, 390 and 430px phone widths.
14. Existing desktop functions remain available.
15. No feature publishes, sends or deploys without explicit operator approval.

14. Coding-agent handoff

Repository:
https://github.com/isaJrKai/Hal-Argumentatio

Branch:
build/frontend-operating-system-v3

Target:
main

Do not merge.
Do not deploy.
Do not publish client assets.
Do not send real communications.
Do not remove existing functions until their replacement is verified.

Mission:
Reorganise HAL around Home, Find, Engage, Build, Deliver and Operate. Fix text distortion, overflow, typography inconsistency and incomplete mobile composition across every authenticated route. Combine overlapping tools into task-based workflows. Make the interface drive actions and durable outcomes rather than primarily displaying modules and metrics.

Before editing:
1. Pin the full source SHA.
2. Install dependencies with the repository lockfile.
3. Run all existing type, unit, integration, security and browser tests.
4. Record exact results.
5. Start the application with controlled test data.
6. Capture every authenticated route at:
   320×568
   360×640
   390×844
   430×932
   768×1024
   1024×768
   1280×800
   1440×900
7. Repeat with dark and light themes.
8. Produce audit/ui/TEXT_LAYOUT_INVENTORY.csv.
9. Produce audit/ui/ROUTE_COMPONENT_INVENTORY.csv.
10. Do not claim a distortion is fixed until its browser regression test passes.

Implementation rules:
- Consolidate index.css and ui-quality-pass.css into one ordered design system.
- Remove fractional font sizes.
- Minimum functional font size is 12px.
- Mobile form controls use at least 16px.
- Add explicit wrap/truncate contracts.
- Replace global window.fetch interception with an explicit API client.
- Split App.tsx into routing, shell and workspace modules.
- Preserve durable task execution and human approval.
- Use URL-addressable workflow state.
- Do not solve mobile by shrinking desktop.
- Do not use hover as the only way to access an action.
- Do not use page-level horizontal scrolling.
- Do not expose internal AI terminology when an operational label exists.
- Do not display queued work as completed.
- Do not invent metrics, outcomes or provider status.
- Do not add another visual library without written approval.
- Do not perform a cosmetic rewrite of working backend logic.

Required tests:
- Playwright viewport matrix.
- Long business name.
- Long email and URL.
- Long generated error.
- Empty, loading, success, partial and failure states.
- Browser zoom at 200%.
- Mobile keyboard with fixed composer/action bar.
- Safe-area layout.
- Keyboard navigation.
- Focus restoration.
- Axe accessibility.
- Visual regression.
- Navigation redirects.
- Resume interrupted workflow.
- Queue status truthfulness.

Deliver:
audit/ui/BASELINE.md
audit/ui/TEXT_LAYOUT_INVENTORY.csv
audit/ui/ROUTE_COMPONENT_INVENTORY.csv
audit/ui/BEFORE_SCREENSHOTS/
audit/ui/AFTER_SCREENSHOTS/
audit/ui/ACCESSIBILITY_RESULTS.md
audit/ui/MOBILE_RESULTS.md
audit/ui/VISUAL_REGRESSION_RESULTS.md
audit/ui/RESIDUAL_RISKS.md
patches/ALL_FRONTEND_CHANGES.diff
SOURCE_REVISION.txt
TARGET_REVISION.txt

Run at completion:
npm run lint
npm test
npm run test:unit
npm run test:integration
npm run test:security
npm run test:api
npm run build
npx playwright test

Record PASS, FAIL or NOT RUN with exact reasons. Never describe an unexecuted test as passing.

15. Product outcome

The finished HAL frontend should feel less like a collection of impressive technical modules and more like an operating system for business work.

The operator should be able to:

Find a business
→ understand the opportunity
→ approve the next action
→ create the right asset
→ contact the prospect safely
→ monitor execution
→ resolve failures
→ deliver work
→ record the result

That is the standard: fewer destinations, stronger workflows, readable text, complete mobile operation and visible evidence for every action.

Sources

1. HAL repository and frontend tree [43][54][68].
2. HAL README and declared platform architecture [41].
3. Current base typography and component rules [80][95].
4. Current quality-pass overrides [96].
5. Existing mobile workspace PR and tested viewport scope [70].
6. Campaign and communications structure [86][89].
7. Prospect and map implementation [88][90].
8. Landing Page Studio and Hermes artifact workflows [87][93].
9. Command palette and current navigation vocabulary [91].
10. Current overview language and metrics [92].
11. Global request interception in main.tsx [94].
12. Public production authentication surface [84].
