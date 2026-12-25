# HAL UX and Interface Standard

**Status:** Product design standard  
**Applies to:** Every operator-facing screen, responsive layout, workflow, integration card and builder-generated interface.

HAL should feel capable without exposing its internal complexity. A screen exists to help an operator complete a real task, not to advertise modules, models or integrations.

## Core interaction laws

1. **Jakob's law — familiar interaction patterns.** Use established patterns from WhatsApp, email, calendars and finance tools where they fit the task. Do not invent interaction models merely to look different.
2. **Hick's law — fewer visible choices.** Present the next useful action and a small number of clear destinations. Put secondary controls inside the relevant workspace.
3. **Fitts's law — reachable controls.** Primary actions should have generous hit areas (at least 44px); mobile primary actions should be easy to reach and never depend on tiny icon-only targets.
4. **Doherty threshold — responsive feedback.** Acknowledge input immediately. Use optimistic UI only when rollback is safe; otherwise show a real loading state or skeleton and preserve the user's work. Do not fake completion to make a screen feel fast.
5. **Miller's law — chunk information.** Group long identifiers, phone numbers, account references and dense settings into readable chunks. Keep related controls together.
6. **Goal-gradient effect — visible progress.** Multi-step setup should show honest progress and the next step, without inventing completion.
7. **Von Restorff effect — one clear emphasis.** Reserve strong accent treatment for the most important action or state, not every card and button.
8. **Aesthetic-usability effect — calm visual quality.** Use consistent spacing, typography, restrained surfaces and meaningful contrast. Avoid decorative chrome that competes with work.
9. **Cognitive load — hide implementation detail.** Group capabilities around user jobs. Do not expose separate panels when they are parts of one workflow.
10. **Conversation unity — one primary conversation surface.** Keep open-ended chat in one canonical place. Model and agent identities are implementation details unless they materially affect trust or the result. Put specialist assistance inside the relevant workflow instead of creating a separate chat destination for every capability.

## Visual and responsive rules

- Body copy: 15px on desktop and 16px on phones; secondary copy remains at least 14px.
- Form labels, badges and supporting metadata: 12px, with essential instructions never reduced below 14px.
- Primary workspace headings: 22px desktop and 20px on phones; section headings should be visibly subordinate.
- Navigation labels: 14px. Navigation glyphs: 18px; ordinary action icons: 16px; inline icons: 14px. Reserve 20px icons for genuinely prominent workspace actions.
- Keep icon glyph size separate from hit-area size. Primary actions and form controls remain at least 44px high; desktop secondary navigation may be 40–42px; mobile navigation targets remain at least 48px.
- Input, select and textarea text remains 16px at every viewport to preserve readable entry and avoid mobile browser zoom. Default control text is 14px unless the workflow requires a larger size.
- Mobile bottom-navigation glyphs: 18px with 12px labels. Do not enlarge icons simply to fill their controls.
- Preserve comfortable line height, wrapping and spacing at 320px, 375px, 768px, 1024px and wide desktop widths.
- Tables may be information-dense, but values, headers and row actions must remain readable and scroll safely.
- Icons must have a clear meaning and accessible label; do not put every icon in a decorative circle or tile.
- Do not reduce typography merely to fit more content. Reflow, group, paginate or progressively disclose it.

## Truthful capability contract

Every user-visible control must be one of:

- **Available:** invokes a real implemented action and reports the server-confirmed result.
- **Needs setup:** the implementation exists, but a clearly named credential, permission or provider configuration is missing.
- **Unverified:** credentials or configuration are saved, but a real provider test has not succeeded. Never show this as Connected.
- **Unavailable:** the feature is not implemented or is not supported. Do not advertise it as an active action.
- **Navigation:** opens an existing screen or resource.

A credential saved is not a connected provider. A webhook URL is not an active integration. A queued or submitted message is not a delivered message. A preview, simulation or local-only change must be labelled as such.

Do not show dead buttons, pretend success, fabricated metrics, unsupported provider logos, or roadmap items as live features. If an action cannot complete, explain the exact missing prerequisite and keep the user's input.

## Conversation and assistant placement

- Maintain one primary conversation space for open-ended operator–assistant dialogue.
- Do not split conversations by model, agent, or internal subsystem.
- Show specialist assistance contextually where it helps complete a task, such as drafting an email or building a landing page.
- Preserve one conversation history and avoid duplicate enquiry or message surfaces for the same interaction.
- Keep provider/model names out of the ordinary interface unless the operator needs them to understand a limitation, source or decision.

## Builder and review requirements

Before shipping a screen or integration:

1. Inventory every visible button, link, menu item, form and keyboard action.
2. Map each action to a real route, server action or navigation destination.
3. Verify loading, empty, success, failure, retry and permission-denied states.
4. Confirm tenant ownership and authorization on the server; never trust a workspace ID supplied by the client.
5. Test desktop, tablet, mobile and keyboard navigation.
6. Check text contrast, zoom/reflow, focus visibility, touch targets and screen-reader labels.
7. Remove unsupported claims and duplicate entry points.
8. Record what is implemented, configured, verified and still blocked.

**Release rule:** If a capability cannot be demonstrated end to end, it must not be presented as available.
