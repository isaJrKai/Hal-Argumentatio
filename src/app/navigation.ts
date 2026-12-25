import type { LucideIcon } from 'lucide-react';
import { Activity, Users, Compass, Map, TrendingUp, Send, Check, Globe, FileCheck, Mail, Sparkles, Calculator, Briefcase, FileCheck2, Building2, FileText, DollarSign, Wallet, Bell, LineChart, ListTodo, RefreshCw, Network, Share2, BookOpen, Settings, Shield, Play } from 'lucide-react';

export type NavigationItem = { id: string; label: string; icon: LucideIcon };
export type NavigationGroup = { group: string; id: string; items: NavigationItem[] };

const WORKSPACE_GROUPS: NavigationGroup[] = [
  { group: 'Home', id: 'home', items: [{ id: 'overview', label: 'Today', icon: Activity }, { id: 'notifications', label: 'Notifications', icon: Bell }] },
  { group: 'Find', id: 'find', items: [
    { id: 'leads', label: 'Prospects', icon: Compass },
    { id: 'board', label: 'Sales pipeline', icon: Users },
    { id: 'map', label: 'Territory map', icon: Map },
  ]},
  { group: 'Engage', id: 'engage', items: [
    { id: 'communications', label: 'Outreach', icon: Send },
    { id: 'campaigns', label: 'Campaigns', icon: TrendingUp },
    { id: 'debrief', label: 'Deal notes', icon: Check },
  ]},
  { group: 'Build', id: 'build', items: [
    { id: 'landing-studio', label: 'Landing pages', icon: Globe },
    { id: 'form-builder', label: 'Lead capture forms', icon: FileCheck },
    { id: 'email-designer', label: 'Email designer', icon: Mail },
    { id: 'hermes-lab', label: 'Creative studio', icon: Sparkles },
    { id: 'calculators', label: 'ROI calculators', icon: Calculator },
    { id: 'whitelabel-reports', label: 'Client reports', icon: Building2 },
    { id: 'document-studio', label: 'Documents', icon: FileText },
    { id: 'contracts', label: 'Contracts', icon: FileCheck2 },
  ]},
  { group: 'Deliver', id: 'deliver', items: [{ id: 'delivery', label: 'Client work', icon: Briefcase }] },
  { group: 'Business', id: 'business', items: [
    { id: 'revenue-intelligence', label: 'Revenue intelligence', icon: LineChart },
    { id: 'financials', label: 'Money', icon: Wallet },
    { id: 'forecasts', label: 'Insights', icon: TrendingUp },
  ]},
  { group: 'Operate', id: 'operate', items: [
    { id: 'work-queue', label: 'Tasks', icon: ListTodo },
    { id: 'work-history', label: 'Work history', icon: Activity },
    { id: 'scheduler', label: 'Schedules', icon: Play },
    { id: 'staff', label: 'Team', icon: Users },
    { id: 'missions', label: 'Missions', icon: Briefcase },
    { id: 'loop-engine', label: 'Operating loop', icon: RefreshCw },
    { id: 'neural', label: 'Decision engine', icon: Network },
    { id: 'drive', label: 'Company vault', icon: FileText },
    { id: 'skills', label: 'Verified tools', icon: Sparkles },
    { id: 'about', label: 'Operating guide', icon: BookOpen },
    { id: 'health', label: 'System status', icon: Activity },
  ]},
  { group: 'Settings', id: 'settings', items: [
    { id: 'credentials', label: 'Settings', icon: Settings },
    { id: 'connectors', label: 'Connections', icon: Share2 },
  ]},
];
const LEGACY_TABS = ['blueprint', 'manual', 'roadmap', 'synaptic'] as const;
const ALL_TAB_IDS = new Set<string>([...WORKSPACE_GROUPS.flatMap(g => g.items.map(i => i.id)), ...LEGACY_TABS]);
export function getNavigationGroups(isAdmin = false): NavigationGroup[] {
  const groups = WORKSPACE_GROUPS.map(g => ({ ...g, items: g.items.map(i => ({ ...i })) }));
  if (isAdmin) groups.find(g => g.id === 'operate')?.items.push({ id: 'admin', label: 'Admin console', icon: Shield });
  return groups;
}
export function getWorkspaceForTab(tab: string): NavigationGroup {
  return WORKSPACE_GROUPS.find(g => g.items.some(i => i.id === tab)) ?? WORKSPACE_GROUPS.find(g => g.id === 'operate')!;
}
const WORKSPACE_ENTRY_TABS: Record<string, string> = {
  home: 'overview',
  find: 'leads',
  engage: 'communications',
  build: 'landing-studio',
  deliver: 'delivery',
  business: 'revenue-intelligence',
  operate: 'work-queue',
  settings: 'credentials',
};

export function getPrimaryNavigationGroups(isAdmin = false): NavigationGroup[] {
  return getNavigationGroups(isAdmin).map(group => {
    // Primary navigation shows one clear entry per workspace. Business opens
    // Revenue Intelligence; Money and Insights remain inside its workspace.
    // Notifications are reached from the global bell and Home workspace.
    if (group.id === 'business') {
      const entry = group.items.find(item => item.id === 'revenue-intelligence')!;
      return { ...group, items: [{ ...entry, label: group.group }] };
    }
    if (group.id === 'settings') {
      const entry = group.items.find(item => item.id === 'credentials')!;
      return { ...group, items: [{ ...entry, label: group.group }] };
    }
    if (group.id === 'home') {
      const entry = group.items.find(item => item.id === 'overview')!;
      return { ...group, items: [{ ...entry, label: group.group }] };
    }
    const entryId = WORKSPACE_ENTRY_TABS[group.id] ?? group.items[0]?.id;
    const entry = group.items.find(item => item.id === entryId) ?? group.items[0];
    return { ...group, items: entry ? [{ ...entry, label: group.group }] : [] };
  });
}


export const DEFAULT_WORKSPACE_SHORTCUT_LIMIT = 4;

/** Keep secondary navigation compact while always retaining the current section. */
export function getVisibleWorkspaceShortcuts(
  items: NavigationItem[],
  activeTab: string,
  expanded = false,
  limit = DEFAULT_WORKSPACE_SHORTCUT_LIMIT,
): NavigationItem[] {
  if (expanded || items.length <= limit) return items;
  const visible = items.slice(0, limit);
  const active = items.find(item => item.id === activeTab);
  if (active && !visible.some(item => item.id === active.id) && visible.length > 0) {
    visible[visible.length - 1] = active;
  }
  return visible;
}

export function getInitialWorkspaceTab(): string {
  if (typeof window === 'undefined') return 'overview';
  const tab = new URLSearchParams(window.location.search).get('tab');
  return tab && (ALL_TAB_IDS.has(tab) || tab === 'admin') ? tab : 'overview';
}
export function getWorkspaceTabFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const tab = new URLSearchParams(window.location.search).get('tab');
  return tab && (ALL_TAB_IDS.has(tab) || tab === 'admin') ? tab : null;
}
export function syncWorkspaceTabToUrl(tab: string, mode: 'push' | 'replace' = 'push'): void {
  if (typeof window === 'undefined' || (!ALL_TAB_IDS.has(tab) && tab !== 'admin')) return;
  const url = new URL(window.location.href);
  url.searchParams.set('workspace', getWorkspaceForTab(tab).id);
  url.searchParams.set('tab', tab);
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next === current) return;
  if (mode === 'replace') window.history.replaceState(window.history.state, '', next);
  else window.history.pushState({ ...(window.history.state ?? {}), halWorkspace: tab }, '', next);
}
