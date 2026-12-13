import { useState } from 'react';
import { Activity, Compass, Send, Sparkles, Briefcase, MoreHorizontal, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { getVisibleWorkspaceShortcuts, getWorkspaceForTab, type NavigationGroup } from '../../app/navigation';

export function WorkspaceHeader({ activeTab, groups, onNavigate, sidebarCollapsed, onToggleSidebar }: {
  activeTab: string;
  groups: NavigationGroup[];
  onNavigate: (tab: string) => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}) {
  const workspace = getWorkspaceForTab(activeTab);
  const group = groups.find(g => g.id === workspace.id) ?? workspace;
  const [expandedWorkspace, setExpandedWorkspace] = useState<string | null>(null);
  const expanded = expandedWorkspace === workspace.id;
  const visibleItems = getVisibleWorkspaceShortcuts(group.items, activeTab, expanded);
  const hiddenCount = group.items.length - visibleItems.length;
  const shortcutsId = `hal-workspace-shortcuts-${workspace.id}`;
  return (
    <header className="hal-workspace-header" aria-label={`${workspace.group} workspace`}>
      <div className="hal-workspace-heading">
        <button
          type="button"
          className="hal-sidebar-toggle"
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
          aria-expanded={!sidebarCollapsed}
          aria-controls="hal-primary-sidebar"
          title={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
        >
          {sidebarCollapsed
            ? <PanelLeftOpen aria-hidden="true" />
            : <PanelLeftClose aria-hidden="true" />}
        </button>
        <h1>{workspace.group}</h1>
      </div>
      <nav id={shortcutsId} className="hal-workspace-shortcuts" aria-label={`${workspace.group} sections`}>
        {visibleItems.map(item => <button type="button" key={item.id} onClick={() => { setExpandedWorkspace(null); onNavigate(item.id); }} aria-current={activeTab === item.id ? 'page' : undefined} className={activeTab === item.id ? 'is-active' : ''}>{item.label}</button>)}
        {hiddenCount > 0 && (
          <button
            type="button"
            className="is-overflow-toggle"
            aria-expanded={expanded}
            aria-controls={shortcutsId}
            onClick={() => setExpandedWorkspace(expanded ? null : workspace.id)}
          >
            {expanded ? 'Show fewer' : `More (${hiddenCount})`}
          </button>
        )}
      </nav>
    </header>
  );
}
const MOBILE_DESTINATIONS = [
  { label: 'Home', tab: 'overview', icon: Activity },
  { label: 'Find', tab: 'leads', icon: Compass },
  { label: 'Engage', tab: 'communications', icon: Send },
  { label: 'Build', tab: 'landing-studio', icon: Sparkles },
  { label: 'Deliver', tab: 'delivery', icon: Briefcase },
];
export function MobileBottomNavigation({ activeTab, onNavigate, onOpenMore }: {
  activeTab: string; onNavigate: (tab: string) => void; onOpenMore: () => void;
}) {
  const activeWorkspace = getWorkspaceForTab(activeTab).id;
  return <nav className="hal-mobile-bottom-nav" aria-label="Primary mobile navigation">
    {MOBILE_DESTINATIONS.map(item => {
      const active = getWorkspaceForTab(item.tab).id === activeWorkspace;
      const Icon = item.icon;
      return <button type="button" key={item.tab} onClick={() => onNavigate(item.tab)} aria-current={active ? 'page' : undefined} className={active ? 'is-active' : ''}><Icon aria-hidden="true" /><span>{item.label}</span></button>;
    })}
    <button type="button" onClick={onOpenMore} aria-label="More workspaces and tools"><MoreHorizontal aria-hidden="true" /><span>More</span></button>
  </nav>;
}
