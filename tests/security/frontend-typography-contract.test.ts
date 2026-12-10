import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const styles = readFileSync('src/index.css', 'utf8');

describe('shared readable typography and layout primitives', () => {
  it('provides a single body, data and type scale', () => {
    expect(styles).toContain('--font-body');
    expect(styles).toContain('--font-data');
    expect(styles).toContain('--text-md');
  });
  it('clamps legacy microtype and defines safe long-text behavior', () => {
    expect(styles).toContain('[class*="text-[10"]');
    expect(styles).toContain('.text-wrap-safe');
    expect(styles).toContain('.text-one-line');
    expect(styles).toContain('.text-two-lines');
    expect(styles).toContain('.data-token');
  });
  it('preserves responsive touch targets, focus and reduced motion', () => {
    expect(styles).toContain('env(safe-area-inset-bottom)');
    expect(styles).toContain('button { min-height:44px; }');
    expect(styles).toContain(':focus-visible');
    expect(styles).toContain('prefers-reduced-motion:reduce');
  });
});
