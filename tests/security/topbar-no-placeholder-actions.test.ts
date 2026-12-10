import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync('src/App.tsx', 'utf8');
const topBar = readFileSync('src/components/TopTelemetryBar.tsx', 'utf8');
const navigation = readFileSync('src/app/navigation.ts', 'utf8');

describe('HAL navigation product language and real header actions', () => {
  it('keeps plain work labels in the single sidebar navigation', () => {
    for (const label of ['Today', 'Prospects', 'Sales pipeline', 'Territory map', 'Campaigns', 'Outreach', 'Landing pages', 'Client work', 'Money', 'Insights', 'Settings']) {
      expect(navigation).toContain(`label: '${label}'`);
    }
    for (const workspace of ['Home', 'Find', 'Engage', 'Build', 'Deliver', 'Operate']) {
      expect(navigation).toContain(`group: '${workspace}'`);
    }
    expect(app).toContain('getPrimaryNavigationGroups');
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
