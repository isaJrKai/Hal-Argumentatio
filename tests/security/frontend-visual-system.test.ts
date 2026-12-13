import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (file: string) => readFileSync(file, 'utf8');
const topbar = read('src/components/TopTelemetryBar.tsx');
const chrome = read('src/components/ui/WorkspaceChrome.tsx');
const app = read('src/App.tsx');
const styles = read('src/index.css');
const card = read('src/components/ui/Card.tsx');
const badge = read('src/components/ui/Badge.tsx');
const metric = read('src/components/ui/MetricCard.tsx');
const engage = read('src/components/UnifiedCommunicationsHub.tsx');
const overview = read('src/components/OverviewPanel.tsx');
const leads = read('src/components/LeadsPanel.tsx');
const landingStudio = read('src/components/LandingPageStudioPanel.tsx');
const sectionEditor = read('src/components/landing/SectionEditor.tsx');
const deliveryHub = read('src/components/DeliveryHub.tsx');
const workQueue = read('src/components/WorkQueuePanel.tsx');
const delivery = read('src/components/DeliveryHub.tsx');
const empty = read('src/components/ui/EmptyState.tsx');
const table = read('src/components/ui/Table.tsx');
const button = read('src/components/ui/Button.tsx');
const decisions = read('docs/HAL_VISUAL_SYSTEM_DECISIONS.md');

describe('Mudaala-informed HAL visual system', () => {
  it('keeps global actions unboxed and visually subordinate to the work', () => {
    expect(topbar).toContain('bg-transparent hover:bg-bg-subtle border-0');
    expect(topbar).not.toContain('hover:border-accent/60');
    expect(topbar).not.toContain('border-l border-border-dim');
    expect(chrome).not.toContain('hal-workspace-eyebrow">Workspace');
  });

  it('uses a quiet active workspace marker instead of a filled tab pill', () => {
    expect(styles).toContain('.hal-workspace-shortcuts button.is-active');
    expect(styles).toContain('border-bottom-color: var(--accent)');
    expect(styles).toContain('background: transparent !important');
    expect(styles).not.toContain(':where(.badge) { border-radius: 9999px;');
  });

  it('flattens default cards and metrics while retaining explicit raised states', () => {
    expect(card).toContain("default: 'bg-transparent text-text-primary'");
    expect(card).toContain("raised: 'bg-bg-overlay border border-border-default rounded-lg");
    expect(metric).toContain('bg-transparent border-0 rounded-none');
    expect(metric).toContain("role={onClick ? 'button' : undefined}");
  });

  it('keeps badges textual and uses dots only for meaningful status', () => {
    expect(badge).toContain('bg-transparent border-0 rounded-none px-0');
    expect(badge).toContain('aria-hidden="true"');
    expect(badge).not.toContain('rounded-full px-');
  });

  it('uses task-first empty states and open data tables', () => {
    expect(empty).not.toContain('rounded-full');
    expect(empty).not.toContain('border-dashed');
    expect(table).not.toContain('rounded-md border border-border-dim');
    expect(table).toContain('divide-y divide-border-dim/50');
    expect(table).not.toContain('select-none');
  });

  it('does not add an outline to every secondary action', () => {
    expect(button).toContain("secondary: 'bg-transparent text-text-secondary");
    expect(button).toContain('outline:');
    expect(button).not.toContain("secondary: 'bg-bg-subtle text-text-primary border border-border-default");
  });

  it('records the product-wide rules and leaves focused control boundaries intact', () => {
    expect(decisions.toLowerCase()).toContain('open canvas by default');
    expect(decisions).toContain('Do not flatten');
    expect(styles).toContain('Surfaces are simplified in the components that own them; no blanket flattening selector.');
    expect(styles).not.toContain('.hal-mobile-workspace :where(div, section, article)[class*="bg-bg-raised"]');
  });

  it('keeps the Home workspace on an open canvas instead of nested summary cards', () => {
    expect(overview).not.toContain('p-3.5 rounded-lg border ${innerBg} ${borderCol}');
    expect(overview).not.toContain('border rounded-xl p-5 relative overflow-hidden flex flex-col justify-between');
    expect(overview).toContain('Recent activity');
    expect(overview).toContain('Local market context');
    expect(overview).toContain('border-y border-border-dim/70');
  });

  it('keeps channel selection readable without a boxed segmented control', () => {
    expect(engage).toContain('role="group" aria-label="Draft channel"');
    expect(engage).toContain('whitespace-nowrap');
    expect(engage).toContain('aria-label="Calendar"');
    expect(engage).not.toContain('flex p-0.5 bg-bg-base border border-border-dim rounded-xl');
    expect(engage).not.toContain('p-1.5 rounded-lg bg-emerald-500/15');
  });

  it('keeps prospect discovery tools and lists on an open canvas', () => {
    expect(leads).not.toContain('bg-card-dark border border-border-dark rounded-sm p-4 space-y-4');
    expect(leads).not.toContain('bg-card-dark border border-border-dark rounded-sm overflow-hidden');
    expect(leads).toContain('border-y border-border-dark/60');
    expect(leads).toContain('text-xs font-semibold text-brand hover:text-text-primary');
    expect(leads).toContain('py-10 text-left text-text-secondary');
  });

  it('uses quiet channel, recipient and dispatch controls in Engage', () => {
    expect(engage).toContain('lg:col-span-5 min-w-0 space-y-4 py-3');
    expect(engage).toContain('lg:col-span-7 min-w-0 space-y-4 py-3');
    expect(engage).toContain('border-l-amber-500');
    expect(engage).toContain('className="border-t border-border-dim/70 pt-4 space-y-3"');
    expect(engage).not.toContain('rounded-2xl bg-bg-raised border border-border-dim p-4');
  });

  it('turns Landing Studio segmented control trays into text tabs', () => {
    expect(landingStudio).not.toContain('flex p-0.5 bg-bg-base border border-border-dim rounded-xl text-xs');
    expect(landingStudio).not.toContain('bg-gradient-to-r from-amber-500 to-orange-500');
    expect(landingStudio).toContain('border-b border-border-dim/70');
    expect(landingStudio).toContain('border-amber-500 text-amber-600');
    expect(landingStudio).toContain('bg-accent hover:bg-accent/90 text-accent-contrast');
  });

  it('reflows Landing Studio actions at phone widths without splitting publish controls', () => {
    expect(landingStudio).toContain('flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between');
    expect(landingStudio).toContain('w-full sm:w-auto flex flex-wrap items-center gap-2');
    expect(landingStudio).toContain('whitespace-nowrap shrink-0');
    expect(landingStudio).toContain("hidden lg:inline-flex min-h-9");
    expect(landingStudio).toContain('flex md:hidden w-full items-center gap-5 border-y border-border-dim/70');
  });

  it('presents Build section ordering as rows, not stacked section cards', () => {
    expect(sectionEditor).toContain('Page layout & order');
    expect(sectionEditor).toContain('Drag to arrange sections');
    expect(sectionEditor).toContain('border-b border-border-dim/60 border-l-2 transition-colors');
    expect(sectionEditor).not.toContain('rounded-xl border transition');
    expect(sectionEditor).toContain('bg-bg-raised border border-border-dim text-text-primary');
  });

  it('uses one concise, responsive eyebrow for Deliver', () => {
    expect(deliveryHub).toContain('Client operations');
    expect(deliveryHub).not.toContain('CLIENT ONBOARDING & PROJECT DELIVERY HUB');
    expect(deliveryHub).not.toContain('Phase 4: Operations & Fulfillment');
  });

  it('flattens Operate task containers without removing input affordances', () => {
    expect(workQueue).toContain('form onSubmit={createTask} className="border-y border-border-dim/70 py-4 space-y-3"');
    expect(workQueue).toContain('mt-1 w-full rounded-md bg-bg-base border border-border-default');
    expect(workQueue).not.toContain('form onSubmit={createTask} className="border border-border-default bg-bg-raised rounded-xl');
    expect(workQueue).not.toContain('border border-border-default bg-bg-raised rounded-lg p-4');
    expect(workQueue).toContain('border-b border-border-dim/70 py-4');
  });

  it('keeps Delivery project and milestone structure without stacking cards', () => {
    expect(delivery).toContain('py-3 border-y border-border-dim/70 space-y-3');
    expect(delivery).toContain('px-2 py-3 border-b border-l-2 cursor-pointer');
    expect(delivery).toContain('py-3 border-b border-border-dim/50');
    expect(delivery).not.toContain('bg-bg-raised border border-border-dim rounded-sm p-5 space-y-4');
    expect(delivery).not.toContain('p-3.5 rounded-sm border transition-all');
    expect(delivery).toContain('bg-bg-raised border border-border-dim rounded-sm max-w-md');
  });

  it('keeps the Home pipeline selectable without rounded stage pills', () => {
    expect(overview).toContain('min-h-10 px-2 py-2 flex items-center justify-between');
    expect(overview).not.toContain('w-full text-left relative h-10 rounded-lg px-3.5');
    expect(overview).toContain('border-l-2 border-accent font-semibold');
    expect(overview).toContain('absolute bottom-0 left-0 h-px');
  });

  it('marks navigation selection without a rounded tile', () => {
    expect(styles).toContain('aside.w-60 .hal-nav-item[aria-current="page"]');
    expect(styles).toContain('border-radius: 0 !important');
    expect(styles).toContain('.hal-mobile-bottom-nav button.is-active::before');
    expect(styles).toContain('background: transparent !important');
  });

  it('removes decorative icon tiles and unverified version chrome from the shell', () => {
    expect(app).not.toContain('v2.0');
    expect(app).not.toContain('h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors');
    expect(app).toContain('hal-nav-item-icon h-5 w-5');
  });
});
