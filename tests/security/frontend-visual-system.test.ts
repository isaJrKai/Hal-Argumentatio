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
    expect(styles).toContain('Inputs, tables, dialogs and intentionally distinct states retain their boundaries.');
  });

  it('removes decorative icon tiles and unverified version chrome from the shell', () => {
    expect(app).not.toContain('v2.0');
    expect(app).not.toContain('h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors');
    expect(app).toContain('hal-nav-item-icon h-5 w-5');
  });
});
