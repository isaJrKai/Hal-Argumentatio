import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync('src/App.tsx', 'utf8');
const topBar = readFileSync('src/components/TopTelemetryBar.tsx', 'utf8');

describe('HAL navigation product language and real header actions', () => {
  it('keeps plain work labels in the single sidebar navigation', () => {
    expect(app).toContain("label: 'Overview'");
    expect(app).toContain("label: 'Leads'");
    expect(app).toContain("label: 'Campaigns'");
    expect(app).toContain("label: 'Outreach'");
    expect(app).toContain("label: 'Landing Pages'");
    expect(app).toContain("label: 'Money'");
    expect(app).toContain("label: 'Insights'");
    expect(app).toContain("label: 'Settings'");
    expect(app).not.toContain("label: 'Mission Control'");
    expect(app).not.toContain("label: 'Prospect Finder'");
    expect(app).not.toContain("label: 'Map Intelligence'");
    expect(app).not.toContain("label: 'HAL Copilot'");
    expect(topBar).not.toContain("label: 'Overview'");
    expect(topBar).not.toContain("label: 'Prospects'");
  });

  it('does not present placeholder actions as working controls', () => {
    expect(topBar).not.toContain('CONTEXTUAL ACTION RIBBON');
    expect(topBar).not.toContain('triggerRibbonAction');
    expect(topBar).not.toContain('Find New Prospects');
    expect(topBar).not.toContain('Recalculate Values');
    expect(topBar).not.toContain('AI Operating Assistant active');
  });
});
