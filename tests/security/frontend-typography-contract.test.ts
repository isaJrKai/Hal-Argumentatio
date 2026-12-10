import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const styles = readFileSync('src/index.css', 'utf8');
const generatedLandingTemplates = [
  readFileSync('src/components/landing/htmlGenerator.ts', 'utf8'),
  readFileSync('src/components/landing/tsxGenerator.ts', 'utf8'),
];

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
  it('does not emit functional landing-page text below the 12px readable floor', () => {
    for (const template of generatedLandingTemplates) {
      expect(template).not.toMatch(/text-\[(?:8|9|10|11)(?:\.\d+)?px\]/);
    }
  });
  it('keeps disabled action labels readable', () => {
    expect(styles).toContain('button:disabled');
    expect(styles).toContain('opacity: 1 !important;');
  });
  it('preserves responsive touch targets, focus and reduced motion', () => {
    expect(styles).toContain('env(safe-area-inset-bottom)');
    expect(styles).toContain('button{min-height:44px;}');
    expect(styles).toContain(':focus-visible');
    expect(styles).toContain('prefers-reduced-motion:reduce');
  });
});
