# HAL visual system decisions

**Status:** Implemented foundation; page-by-page review remains an ongoing quality requirement.  
**Reference:** Mudaala UX Philosophy Standard and front-end geometry and rhythm contract.  
**Scope:** Authenticated workspace shell, shared UI primitives, and targeted route-level visual changes across Home, Find, Engage, Build, Deliver and Operate.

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
- Removed the generic mobile selector that flattened arbitrary raised containers; page surfaces are now simplified where their owning components can preserve the right control boundaries.
- Changed workspace shortcuts from filled bordered pills to plain text destinations with a restrained active underline.
- Removed decorative icon tiles from desktop and mobile primary navigation; current selection is indicated by an accent line instead of a filled rounded tile.
- Removed the unverified static v2.0 marker.
- Flattened default shared Card and MetricCard surfaces; explicit raised/accent/error/warning/success treatments remain available when a page needs them.
- Made the shared Badge textual by default, with small semantic dots only for active, warning and danger states.
- Rewrote shared empty states around the reason, next useful action and expected outcome without a dashed card or icon medallion.
- Reduced the visual frame around shared tables while retaining row dividers and header structure.
- Made secondary buttons quiet by default; outline remains available when an action genuinely needs a control boundary.
- Reworked the Home summary, Market Context and KPI briefing to use one open canvas, measured spacing and simple data dividers instead of nested cards.
- Flattened Home pipeline stages into clickable rows with semantic dots, restrained selection markers and thin progress traces; remaining Home analytics sections now use open sections and row separators.
- Simplified the Engage channel selector into non-wrapping text tabs, shortened channel labels, removed decorative service icon tiles, and kept channel availability explicit.
- Removed the outer card frames from the forecast and pipeline modules, simplified forecast status treatments, and retained the selectable pipeline stages as controls.
- Simplified Find discovery controls, prospect summary metrics, filters, list and empty states without changing their search, import, selection or map behaviour.
- Reshaped Engage bridge telemetry, prospect directory and message composer as an open two-column workspace; kept real recipient inputs, message fields, consent/dispatch availability and action states explicit.
- Replaced Landing Studio's toolbar segmented trays and gradient button hierarchy with text tabs, clear active markers, quieter utilities and one clear save action; the page preview and its own theme remain separate.
- Reflowed the Build toolbar for narrow screens, surfaced Save and Publish as stable actions, and moved nonessential controls out of the phone toolbar.
- Converted the Landing Studio section editor's stacked rounded tiles into a numbered-by-order list with a small selected marker; editing inputs remain bounded.
- Simplified the Deliver mobile page eyebrow to one short descriptor rather than repeating the title in a second long label.
- Flattened Operate status counts, capability disclosure, task form and task rows while keeping input boundaries, task actions and evidence/receipt blocks intact.
- Simplified Deliver project list, project metrics, milestone sequence and asset intake; the project onboarding modal and form controls remain intentionally contained.

## Audit coverage and limitations

The source review covered the main application shell and global styles, the route-to-component inventory, all 62 top-level component files, and the shared UI primitives. Rendered desktop screenshots were inspected for Home, Find, Engage, Build, Deliver and Operate; a mobile Home screenshot was also inspected. The scan identified repeated border, radius, and micro-label patterns across high-use workspaces including Overview, Prospects, Campaigns, Settings, Insights, Money, Outreach, and specialist tools.

This is a substantial visual-system and high-traffic-route pass, not a claim that every one of the 62 screens has been individually redesigned. Settings, reports, specialist tools and lower-frequency modules remain candidates for rendered route-by-route refinement. Inline surface treatments should be simplified only where they do not improve comprehension, interaction, or trust.

## Explicit non-goals

- No route, workflow, permission, tenant, data, provider or business rule was intentionally changed.
- No wholesale palette rebrand or Mudaala commerce-specific UI was copied into HAL.
- No removal of a useful table boundary, input affordance, modal surface, focus indicator or status colour.
- No claim that a source-level style scan alone proves every production screen is visually correct.

## Verification required

Run type-check, the complete test suite and production build. Review the global shell and representative routes at phone, tablet and desktop widths. Confirm keyboard focus and text selection, and inspect the authenticated experience rather than relying only on the sign-in page.
