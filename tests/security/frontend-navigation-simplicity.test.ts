import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.tsx', 'utf8');
const navigation = readFileSync('src/app/navigation.ts', 'utf8');
const chrome = readFileSync('src/components/ui/WorkspaceChrome.tsx', 'utf8');
const topbar = readFileSync('src/components/TopTelemetryBar.tsx', 'utf8');
const styles = readFileSync('src/index.css', 'utf8');

describe('HAL premium, single-home navigation contract', () => {
  it('keeps the primary destinations concise and gives Settings a permanent destination', () => {
    for (const label of ['Home', 'Find', 'Engage', 'Build', 'Deliver', 'Business', 'Settings']) {
      expect(navigation).toContain(`group: '${label}'`);
    }
    expect(navigation).toContain("settings: 'credentials'");
    expect(navigation).toContain("business: 'revenue-intelligence'");
    expect(navigation).toContain("id: 'credentials', label: 'Settings'");
  });

  it('keeps Business as one primary destination with Money and Insights inside it', () => {
    expect(navigation).toContain("id: 'revenue-intelligence', label: 'Revenue intelligence'");
    expect(navigation).toContain("id: 'financials', label: 'Money'");
    expect(navigation).toContain("id: 'forecasts', label: 'Insights'");
    expect(navigation).toContain("if (group.id === 'business')");
    const businessGroup = navigation.split("{ group: 'Business'")[1]?.split("{ group: 'Operate'")[0] ?? '';
    expect(businessGroup).not.toContain("id: 'notifications'");
  });

  it('keeps notifications accessible from the global bell and Home workspace', () => {
    expect(navigation).toContain("id: 'notifications', label: 'Notifications'");
    expect(topbar).toContain("setActiveTab('notifications')");
    expect(topbar).toContain('Notifications');
    expect(app).toContain("activeTab === 'notifications'");
  });

  it('retains all existing operational destinations and their panel routes', () => {
    for (const tab of ['overview', 'leads', 'board', 'map', 'communications', 'campaigns', 'landing-studio', 'form-builder', 'email-designer', 'delivery', 'work-queue', 'connectors', 'health', 'credentials', 'financials', 'forecasts', 'revenue-intelligence']) {
      expect(navigation).toContain(`id: '${tab}'`);
      expect(app).toContain(`activeTab === '${tab}'`);
    }
  });

  it('keeps five primary mobile destinations and the More drawer', () => {
    for (const label of ['Home', 'Find', 'Engage', 'Build', 'Deliver']) expect(chrome).toContain(`label: '${label}'`);
    expect(chrome).toContain('aria-label="More workspaces and tools"');
    expect(chrome).toContain('<span>More</span>');
    expect(app).toContain('<MobileBottomNavigation');
    expect(styles).toContain('.hal-mobile-bottom-nav');
  });

  it('allows the desktop sidebar to be hidden and restored from the workspace header', () => {
    expect(app).toContain('const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)');
    expect(app).toContain("style={isSidebarCollapsed ? { display: 'none' } : undefined}");
    expect(app).toContain('id="hal-primary-sidebar"');
    expect(chrome).toContain("aria-label={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}");
    expect(chrome).toContain('aria-controls="hal-primary-sidebar"');
    expect(chrome).toContain('PanelLeftClose');
    expect(chrome).toContain('PanelLeftOpen');
    expect(styles).toContain('.hal-sidebar-toggle');
  });

  it('uses unboxed sidebar glyphs and keeps navigation accessible', () => {
    expect(app).toContain('aria-current={active ?');
    expect(app).toContain('aria-label="Main navigation"');
    expect(styles).toContain('Premium navigation: icon glyphs sit directly on the rail');
    expect(styles).toContain('border: 0 !important');
  });

  it('syncs active workspace with URL and browser history', () => {
    expect(app).toContain('getInitialWorkspaceTab');
    expect(app).toContain('getWorkspaceTabFromUrl');
    expect(app).toContain('popstate');
    expect(navigation).toContain("searchParams.set('tab', tab)");
    expect(navigation).toContain("searchParams.set('workspace', getWorkspaceForTab(tab).id)");
  });
});
