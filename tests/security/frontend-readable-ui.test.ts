import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/index.css', 'utf8');
const app = readFileSync('src/App.tsx', 'utf8');
const topbar = readFileSync('src/components/TopTelemetryBar.tsx', 'utf8');
const standard = readFileSync('docs/HAL_UX_AND_INTERFACE_STANDARD.md', 'utf8');

describe('HAL readable premium interface contract', () => {
  it('uses a readable 16px baseline and non-microtext controls', () => {
    expect(css).toContain('--hal-body-size: 16px');
    expect(css).toContain('font-size: var(--hal-body-size) !important');
    expect(css).toContain('min-height: 44px');
    expect(css).toContain('font-size: 15px !important');
  });

  it('uses larger navigation icons and comfortable destinations', () => {
    expect(app).toContain('hal-nav-item-icon h-5 w-5');
    expect(css).toContain('width: 21px !important');
    expect(css).toContain('min-height: 48px !important');
  });

  it('keeps mobile bottom navigation legible and touchable', () => {
    expect(css).toContain('.hal-mobile-bottom-nav button');
    expect(css).toContain('min-height: 56px');
    expect(css).toContain('width: 23px !important');
  });

  it('keeps top-level search and notification controls at a usable scale', () => {
    expect(topbar).toContain('w-5 h-5');
    expect(css).toContain('.hal-global-search-control { min-height: 44px');
  });

  it('requires truthful capability states and familiar UX principles', () => {
    for (const rule of ['Jakob', 'Hick', 'Fitts', 'Doherty', 'Miller', 'Truthful capability contract', 'Release rule']) {
      expect(standard).toContain(rule);
    }
  });
});
