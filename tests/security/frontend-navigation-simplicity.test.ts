import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const app = readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

describe('HAL primary navigation simplicity contract', () => {
  it('keeps exactly eight primary workspaces', () => {
    const start = app.indexOf("group: 'WORKSPACE'");
    const end = app.indexOf("group: 'MORE TOOLS'", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const primary = app.slice(start, end);
    const ids = Array.from(primary.matchAll(/\{ id: '([^']+)'/g), match => match[1]);
    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
    expect(ids).toEqual([
      'overview',
      'leads',
      'campaigns',
      'communications',
      'landing-studio',
      'financials',
      'forecasts',
      'credentials',
    ]);
  });

  it('keeps advanced destinations available behind one collapsible More tools group', () => {
    expect(app).toContain("group: 'MORE TOOLS'");
    expect(app.match(/aria-expanded=\{showMoreNavigation\}/g)?.length).toBe(2);
    expect(app).toContain("group.group !== 'MORE TOOLS' || showMoreNavigation");
    for (const tab of ['board', 'map', 'work-queue', 'delivery', 'contracts', 'document-studio', 'connectors', 'health']) {
      expect(app).toContain(`id: '${tab}'`);
    }
  });

  it('does not show duplicate chat destinations', () => {
    expect(app).toContain("{ id: 'chat', label: 'HAL Assistant'");
    expect(app).not.toContain("label: 'HAL Chat'");
    expect(app).not.toContain("label: 'HAL Copilot'");
  });

  it('declares navigation hooks before any route-specific early return', () => {
    const hook = app.indexOf('const [showMoreNavigation, setShowMoreNavigation] = useState(false)');
    const earlyReturn = app.indexOf('if (publicAuditId)');
    expect(hook).toBeGreaterThanOrEqual(0);
    expect(earlyReturn).toBeGreaterThanOrEqual(0);
    expect(hook).toBeLessThan(earlyReturn);
  });

  it('routes all eight primary workspace destinations to existing panels', () => {
    for (const tab of ['overview', 'leads', 'campaigns', 'communications', 'landing-studio', 'financials', 'forecasts', 'credentials']) {
      expect(app).toContain(`activeTab === '${tab}'`);
    }
  });
});
