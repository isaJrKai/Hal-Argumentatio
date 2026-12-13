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
const leads = read('src/components/LeadsPanel.tsx');
const studio = read('src/components/LandingPageStudioPanel.tsx');
const sectionEditor = read('src/components/landing/SectionEditor.tsx');
const workQueue = read('src/components/WorkQueuePanel.tsx');
const delivery = read('src/components/DeliveryHub.tsx');
const overview = read('src/components/OverviewPanel.tsx');
const empty = read('src/components/ui/EmptyState.tsx');
const table = read('src/components/ui/Table.tsx');
const button = read('src/components/ui/Button.tsx');
const decisions = read('docs/HAL_VISUAL_SYSTEM_DECISIONS.md');

describe('HAL purposeful visual system', () => {
  it('bounds Search and its shortcut while keeping Ask HAL open', () => {
    expect(topbar).toContain('hal-global-search-control flex-1 max-w-lg');
    expect(topbar).toContain('bg-bg-raised hover:bg-bg-subtle border border-border-dim');
    expect(topbar).toContain('rounded-md border border-border-dim bg-bg-base');
    expect(topbar).toContain('aria-label="Ask HAL"');
    expect(topbar).toContain('border-0 bg-transparent hover:bg-bg-subtle');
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
    expect(styles).toContain('Surfaces are simplified in their owning components; no global card-flattening override.');
    expect(styles).not.toContain('.hal-mobile-workspace :where(div, section, article)[class*="bg-bg-raised"]');
  });

  it('keeps Home pipeline stages as selectable rows rather than coloured pill cards', () => {
    expect(overview).toContain('aria-pressed={selectedStage === \'new\'}');
    expect(overview).toContain('border-b border-border-dim/70 border-l-2');
    expect(overview).toContain('↓ {rate1to2}% qualification');
    expect(overview).not.toContain('rounded-lg px-3.5 flex items-center justify-between text-xs transition-all cursor-pointer overflow-hidden border');
    expect(overview).not.toContain('bg-indigo-500/20');
    expect(overview).not.toContain('bg-info-dim/60');
    expect(overview).not.toContain('bg-warning-dim/60');
    expect(overview).not.toContain('bg-positive-dim/60');
    expect(overview).not.toContain('bg-bg-base/90 px-2 py-0.5 rounded-md border');
  });

  it('contains distinct Home modules while keeping KPI and task summaries open', () => {
    expect((overview.match(/hal-overview-surface/g) || []).length).toBe(6);
    expect(styles).toContain('.hal-overview-surface {');
    expect(overview).not.toContain('p-3.5 rounded-lg border ${innerBg} ${borderCol}');
    expect(overview).not.toContain('border rounded-xl p-5 relative overflow-hidden flex flex-col justify-between');
    expect(overview).toContain('Recent activity');
    expect(overview).toContain('Local market context');
    expect(overview).toContain('border-y border-border-dim/70');
    expect(overview).toContain('Task status is not yet tracked on this overview.');
  });

  it('keeps channel selection readable without a boxed segmented control', () => {
    expect(engage).toContain('role="group" aria-label="Draft channel"');
    expect(engage).toContain('whitespace-nowrap');
    expect(engage).toContain('aria-label="Calendar"');
    expect(engage).not.toContain('flex p-0.5 bg-bg-base border border-border-dim rounded-xl');
    expect(engage).not.toContain('p-1.5 rounded-lg bg-emerald-500/15');
  });

  it('keeps Find actions and empty states on an open canvas while retaining field boundaries', () => {
    expect(leads).not.toContain('bg-card-dark border border-border-dark rounded-sm p-4 space-y-4');
    expect(leads).not.toContain('bg-card-dark border border-border-dark rounded-sm py-12');
    expect(leads).not.toContain('bg-card-dark p-4 border border-border-dark rounded-sm');
    expect(leads).toContain('bg-card-inner border border-border-dark');
    expect(leads).toContain('border-y border-border-dark/60');
  });

  it('keeps Engage channel, recipient and history surfaces flat but preserves form controls', () => {
    expect(engage).not.toContain('lg:col-span-5 rounded-2xl bg-bg-raised border border-border-dim');
    expect(engage).not.toContain('lg:col-span-7 rounded-2xl bg-bg-raised border border-border-dim');
    expect(engage).not.toContain('p-3 rounded-xl border transition cursor-pointer');
    expect(engage).not.toContain('rounded-2xl bg-bg-raised border border-border-dim p-5');
    expect(engage).toContain('bg-bg-base border border-border-default');
  });

  it('uses quiet active-underlined controls in Landing Studio instead of nested pills or gradients', () => {
    expect(studio).not.toContain('flex p-0.5 bg-bg-base border border-border-dim rounded-xl');
    expect(studio).not.toContain('bg-gradient-to-r from-amber-500 to-orange-500');
    expect(studio).toContain('border-amber-500 text-amber-600');
    expect(studio).toContain('aria-label="Landing page title"');
  });

  it('keeps Operate and Deliver on an open canvas while preserving task and project controls', () => {
    expect(workQueue).not.toContain('border border-border-default bg-bg-raised rounded-lg p-4');
    expect(workQueue).not.toContain('border border-dashed border-border-default rounded-xl p-10');
    expect(workQueue).toContain('bg-bg-base border border-border-default');
    expect(delivery).not.toContain('bg-bg-raised border border-border-dim rounded-sm p-4 space-y-3');
    expect(delivery).not.toContain('p-3 rounded-sm border cursor-pointer transition-all');
    expect(delivery).toContain('bg-bg-dark border border-border-dim');
  });

  it('groups Home analytics and provider configuration states without removing drilldowns', () => {
    expect(overview).toContain('hal-overview-surface flex flex-col justify-between min-h-[300px]');
    expect(overview).not.toContain('border rounded-xl p-5 flex flex-col justify-between min-h-[300px]');
    expect(overview).not.toContain('border rounded-xl p-5 shadow-sm');
    expect(overview).toContain('my-3 pl-3 py-2 border-l-2 border-accent');
    expect(overview).toContain('rounded-md border border-border-dim/70 bg-bg-raised/40 p-3');
    expect(overview).toContain('Not configured');
    expect(overview).toContain('Configured · unverified');
  });

  it('removes the remaining Prospect converted-count tile', () => {
    expect(leads).not.toContain('px-3.5 py-1.5 border border-border-dim rounded bg-bg-raised text-center min-w-[100px]');
    expect(leads).toContain('min-w-[88px] text-left');
  });

  it('renders Build section ordering as open rows while keeping editing fields bounded', () => {
    expect(sectionEditor).toContain('Page layout &amp; order');
    expect(sectionEditor).toContain('Drag to arrange sections');
    expect(sectionEditor).toContain('border-b border-border-dim/60 border-l-2 transition-colors');
    expect(sectionEditor).not.toContain('rounded-xl border transition');
    expect(sectionEditor).toContain('bg-bg-raised border border-border-dim text-text-primary');
  });

  it('keeps only the essential Build actions in a stable mobile grid', () => {
    expect(studio).toContain('hal-studio-generate');
    expect(studio).toContain('hal-studio-save');
    expect(studio).toContain('hal-studio-publish');
    expect(styles).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
    expect(styles).toContain('.hal-studio-actions .hal-studio-publish');
    expect(styles).toContain('.hal-studio-test-lead');
    expect(styles).toContain('white-space: nowrap');
  });

  it('keeps Find filters usable on a phone and removes the empty detail-card frame', () => {
    expect(leads).toContain('leads-filter-actions grid grid-cols-2 sm:grid-cols-4');
    expect(leads).toContain('aria-label="Add lead"');
    expect(leads).toContain('aria-label="Verify all leads"');
    expect(leads).toContain('> Add');
    expect(leads).toContain("verifyingAllGrounding ? 'Checking…' : 'Verify'");
    expect(leads).toContain('w-full min-w-0 bg-card-inner border border-border-dark');
    expect(leads).not.toContain('bg-card-dark border border-border-dark rounded-sm p-5 flex flex-col justify-between h-fit min-h-[500px]');
    expect(leads).toContain('Select a prospect to view operational details and activity.');
  });

  it('reflows the Landing Studio toolbar instead of compressing its actions on mobile', () => {
    expect(studio).toContain('hal-studio-toolbar');
    expect(studio).toContain('hal-studio-identity');
    expect(studio).toContain('hal-studio-navigation');
    expect(studio).toContain('hal-studio-actions');
    expect(studio).toContain('hal-studio-mobile-view-toggle');
    expect(studio).not.toContain('flex md:hidden p-0.5 bg-bg-base border border-border-dim rounded-xl');
    expect(styles).toContain('.hal-studio-toolbar');
    expect(styles).toContain('grid-template-columns: minmax(0, 1fr)');
  });

  it('uses responsive, task-first copy in the client delivery workspace', () => {
    expect(delivery).not.toContain('Phase 4: Operations & Fulfillment');
    expect(delivery).toContain('Client delivery');
    expect(delivery).toContain('Select a project to inspect its delivery milestones.');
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
