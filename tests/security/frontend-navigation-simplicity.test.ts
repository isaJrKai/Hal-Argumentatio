import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.tsx', 'utf8');
const navigation = readFileSync('src/app/navigation.ts', 'utf8');
const chrome = readFileSync('src/components/ui/WorkspaceChrome.tsx', 'utf8');
const styles = readFileSync('src/index.css', 'utf8');

describe('HAL six-workspace navigation contract', () => {
  it('defines Home, Find, Engage, Build, Deliver and Operate', () => {
    for (const label of ['Home', 'Find', 'Engage', 'Build', 'Deliver', 'Operate']) {
      expect(navigation).toContain(`group: '${label}'`);
    }
  });

  it('keeps the global navigation to six entry points while retaining contextual destinations', () => {
    expect(navigation).toContain('getPrimaryNavigationGroups');
    expect(navigation).toContain("find: 'leads'");
    expect(navigation).toContain("engage: 'communications'");
    expect(navigation).toContain("build: 'landing-studio'");
    expect(navigation).toContain("deliver: 'delivery'");
    expect(navigation).toContain("operate: 'work-queue'");
    expect(app).toContain('primaryNavigationGroups.map');
    expect(app).toContain('<WorkspaceHeader activeTab={activeTab} groups={navigationGroups}');
  });

  it('keeps existing operational destinations reachable', () => {
    for (const tab of ['overview', 'leads', 'board', 'map', 'communications', 'campaigns', 'landing-studio', 'form-builder', 'email-designer', 'delivery', 'work-queue', 'connectors', 'health', 'credentials']) {
      expect(navigation).toContain(`id: '${tab}'`);
      expect(app).toContain(`activeTab === '${tab}'`);
    }
  });

  it('exposes five primary mobile destinations and the workspace drawer', () => {
    for (const label of ['Home', 'Find', 'Engage', 'Build', 'Deliver']) expect(chrome).toContain(`label: '${label}'`);
    expect(chrome).toContain('aria-label="More workspaces and tools"');
    expect(chrome).toContain('<span>More</span>');
    expect(app).toContain('<MobileBottomNavigation');
    expect(styles).toContain('grid-template-columns:repeat(6,minmax(0,1fr))');
    expect(styles).toContain('.hal-workspace-shortcuts{display:flex');
  });

  it('syncs active workspace with URL and browser history', () => {
    expect(app).toContain('getInitialWorkspaceTab');
    expect(app).toContain('getWorkspaceTabFromUrl');
    expect(app).toContain('popstate');
    expect(navigation).toContain("searchParams.set('tab', tab)");
    expect(navigation).toContain("searchParams.set('workspace', getWorkspaceForTab(tab).id)");
  });

  it('keeps navigation accessible', () => {
    expect(app).toContain('<WorkspaceHeader');
    expect(app).toContain('aria-current={active ?');
    expect(app).toContain('aria-modal="true"');
    expect(app).toContain('aria-label="Main navigation"');
  });
});
