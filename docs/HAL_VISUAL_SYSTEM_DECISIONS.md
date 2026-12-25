# HAL visual system decisions

**Status:** Implemented foundation; page-by-page review remains an ongoing quality requirement.  
**Reference:** Mudaala UX Philosophy Standard and front-end geometry and rhythm contract.  
**Scope:** Authenticated workspace shell, shared UI primitives, Home, Find, Engage, Build, Operate and Deliver workspace surfaces.

## The decision

HALBiz should expose useful business work, not its component inventory. The workspace should feel calm and direct: the user sees the task, the relevant information, and the next action. Surfaces and decoration must earn their place.

The Mudaala UX philosophy is used as a design decision method, not copied as a brand or applied mechanically. It asks who arrived, what they need, what must be understood now, which information belongs together, what happens on a phone, and what successful completion looks like. It explicitly rejects adding cards, badges, borders or accordions merely to demonstrate a principle.

## Rules adopted

1. **Open canvas by default.** Use spacing, alignment, typography and proximity to establish hierarchy. Do not wrap every metric, section, navigation item or status in a rectangle.
2. **Boundaries are purposeful.** Keep clear edges on inputs, selects, focused controls, dense data tables, dialogs, popovers and surfaces where containment improves comprehension. Do not flatten those simply to meet a visual rule.
3. **Circles are semantic, not decorative.** Reserve circular geometry for actual indicators, progress marks or a user/avatar treatment when appropriate. Navigation icons sit directly on the rail. Status labels are textual by default.
4. **One clear emphasis.** Use the accent for the active destination, primary action, or a material state. Do not make every button, badge, icon or container compete for attention.
5. **Reveal specialist complexity in context.** Keep the primary workspace visible; disclose secondary tools when relevant. Avoid duplicating global controls in each page.
6. **Preserve readable geometry.** Use the 4px spacing scale, sensible line lengths, tabular numerals, at least 12px supporting labels, and accessible touch/focus targets.
7. **Truthful states only.** Loading, empty, failure, disabled, queued, saved and completed states must describe what actually happened. Do not use visual confidence to imply operational proof.
8. **Responsive by journey.** Desktop may use a focused workspace with contextual detail. On phones, reflow into one clear reading and action path; do not merely shrink the desktop layout.

## Changes in this pass

- Simplified the global header: territory selection, search, Ask HAL, notifications and account actions no longer default to bordered mini-cards.
- Changed workspace shortcuts from filled bordered pills to plain text destinations with a restrained active underline.
- Removed decorative icon tiles from desktop and mobile primary navigation; current selection is indicated by an accent line instead of a filled rounded tile.
- Removed the unverified static v2.0 marker.
- Flattened default shared Card and MetricCard surfaces; explicit raised/accent/error/warning/success treatments remain available when a page needs them.
- Made the shared Badge textual by default, with small semantic dots only for active, warning and danger states.
- Rewrote shared empty states around the reason, next useful action and expected outcome without a dashed card or icon medallion.
- Reduced the visual frame around shared tables while retaining row dividers and header structure.
- Made secondary buttons quiet by default; outline remains available when an action genuinely needs a control boundary.
- Reworked the Home summary, Market Context and KPI briefing to use one open canvas, measured spacing and simple data dividers instead of nested cards.
- Replaced the Home pipeline's full-width colour-filled stage pills with selectable text rows, thin dividers and a narrow active-stage marker; stage counts and conversion rates remain visible without count capsules.
- Simplified the Engage channel selector into non-wrapping text tabs, shortened channel labels, removed decorative service icon tiles, and kept channel availability explicit.
- Reworked Find prospect harvesting, spreadsheet/export disclosures, filters and empty states as open rows rather than nested panels; input and select boundaries remain.
- Flattened the Engage bridge telemetry, prospect directory, recipient summary and dispatch history; selectable prospects now use a quiet left-edge selection marker.
- Replaced Landing Studio's nested pill toolbars with underlined tabs and unboxed viewport/zoom actions; primary Save and AI actions remain identifiable without gradients or shadows.
- Converted Operate task metrics, worker availability, task creation and task records into ruled sections and rows; raised form labels to a readable 12px scale.
- Flattened Deliver project lists and project sections, using a left-edge selection indicator and retaining the onboarding modal and form boundaries.
- Removed the outer card frames from the forecast and pipeline modules, simplified forecast status treatments, and retained the selectable pipeline stages as controls.
- Flattened the remaining Home prospect-breakdown, connected-apps, task and recent-activity sections while retaining their interactive drilldowns and data.
- Removed the final framed conversion-count tile from Find.
- Reworked the Landing Studio section-order editor into a selectable list with a compact active marker, retaining form-control boundaries.
- Reworked the mobile Landing Studio action area into a two-column action grid: theme and specialist utilities are hidden from the narrow toolbar, while Generate, Save and Publish remain visible and non-wrapping.
- Removed the old blanket mobile card-flattening selector; the components now own their surface and control-boundary decisions.

## Audit coverage and limitations

The source review covered the main application shell and global styles, the route-to-component inventory, all 62 top-level component files, and the shared UI primitives. The scan identified repeated border, radius, and micro-label patterns across high-use workspaces including Overview, Prospects, Campaigns, Settings, Insights, Money, Outreach, and specialist tools.

This is a product-wide visual-system and representative high-use route correction, not a claim that all 62 component files have been individually redrawn. Remaining low-traffic and specialist views continue to use the shared primitives and still require rendered review before further surface-specific changes. Existing feature-specific layouts remain in place. Rendered review was performed for the six core workspaces at desktop and selected mobile widths; additional specialist routes still require dedicated review.

## Explicit non-goals

- No route, workflow, permission, tenant, data, provider or business rule was intentionally changed.
- No wholesale palette rebrand or Mudaala commerce-specific UI was copied into HAL.
- No removal of a useful table boundary, input affordance, modal surface, focus indicator or status colour.
- No claim that a source-level style scan alone proves every production screen is visually correct.

## Verification required

Run type-check, the complete test suite and production build. Review the global shell and representative routes at phone, tablet and desktop widths. Confirm keyboard focus and text selection, and inspect the authenticated experience rather than relying only on the sign-in page.


## Corrective refinement — intentional containment (13 December 2026)

The first open-canvas pass overcorrected on selected screens: removing a frame is not automatically a usability improvement. Visual boundaries must distinguish independent controls, functional areas and configuration responsibilities where proximity alone is not enough.

- Global Search is a bounded control and its `⌘K` shortcut is a distinct, lightly bounded keycap. Ask HAL remains open and unframed because it is a conversational entry point, not a search field.
- Home's workspace summary, market context, demand forecast, pipeline, prospect breakdown and connected-apps modules each receive a quiet, consistent surface. These are independent areas with different information and actions; the boundary prevents adjacent content from visually running together.
- Each connected-app tile has its own restrained boundary so its provider, configuration state and Configure action read as one unit.
- The KPI briefing keeps its ruled strip and internal dividers rather than becoming another card. The small task and recent-activity summaries remain open because spacing and a simple divider are sufficient.
- Configuration screens retain section-level boundaries around separate responsibilities. Inputs, selects, status messages, dialogs and selectable controls retain their own functional affordances.

This is a selective correction, not a return to wrapping every element in a card. Do not propagate `hal-overview-surface` to every section by default; add a surface only when it represents a distinct task, independent control group or information domain.
