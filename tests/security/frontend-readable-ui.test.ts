import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/index.css', 'utf8');
const app = readFileSync('src/App.tsx', 'utf8');
const topbar = readFileSync('src/components/TopTelemetryBar.tsx', 'utf8');
const standard = readFileSync('docs/HAL_UX_AND_INTERFACE_STANDARD.md', 'utf8');

describe('HAL proportioned and readable interface contract', () => {
  it('uses a measured desktop/mobile type scale and readable controls', () => {
    expect(css).toContain('--hal-body-size: 15px');
    expect(css).toContain('--hal-mobile-body-size: 16px');
    expect(css).toContain('--hal-secondary-size: 14px');
    expect(css).toContain('--hal-label-size: 12px');
    expect(css).toContain('--hal-control-size: 14px');
    expect(css).toContain('font-size: var(--hal-body-size) !important');
    expect(css).toContain('font-size: 16px !important');
    expect(css).toContain('min-height: 44px');
  });

  it('uses balanced navigation icons without shrinking accessible targets', () => {
    expect(app).toContain('hal-nav-item-icon h-5 w-5');
    expect(css).toContain('--hal-icon-navigation-size: 18px');
    expect(css).toContain('width: var(--hal-icon-navigation-size) !important');
    expect(css).toContain('min-height: 42px !important');
    expect(css).toContain('min-height: 44px !important');
  });

  it('keeps mobile bottom navigation compact and touchable', () => {
    expect(css).toContain('.hal-mobile-bottom-nav button');
    expect(css).toContain('min-height: 48px');
    expect(css).toContain('width: 18px !important');
    expect(css).toContain('font-size: 12px !important');
  });

  it('keeps top-level search and notification controls at a usable scale', () => {
    expect(topbar).toContain('w-5 h-5');
    expect(css).toContain('.hal-global-search-control { min-height: 44px');
    expect(css).toContain('width: 17px !important');
  });

  it('requires truthful capability states and familiar UX principles', () => {
    for (const rule of ['Jakob', 'Hick', 'Fitts', 'Doherty', 'Miller', 'Truthful capability contract', 'Release rule']) {
      expect(standard).toContain(rule);
    }
  });
});
