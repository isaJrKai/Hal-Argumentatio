import { describe, expect, it } from 'vitest';
import { getNavigationGroups, getVisibleWorkspaceShortcuts } from '../../src/app/navigation';
import { readFileSync } from 'node:fs';

const workspaceChrome = readFileSync('src/components/ui/WorkspaceChrome.tsx', 'utf8');
const revenueView = readFileSync('src/components/RevenueIntelligenceView.tsx', 'utf8');

describe('workspace secondary navigation disclosure', () => {
  it('keeps large workspaces to four secondary shortcuts by default and retains the active item', () => {
    const groups = getNavigationGroups();
    const build = groups.find(group => group.id === 'build')!;
    const operate = groups.find(group => group.id === 'operate')!;
    expect(getVisibleWorkspaceShortcuts(build.items, 'contracts')).toHaveLength(4);
    expect(getVisibleWorkspaceShortcuts(build.items, 'contracts').some(item => item.id === 'contracts')).toBe(true);
    expect(getVisibleWorkspaceShortcuts(operate.items, 'health')).toHaveLength(4);
    expect(getVisibleWorkspaceShortcuts(operate.items, 'health').some(item => item.id === 'health')).toBe(true);
  });

  it('allows every destination to be revealed without removing existing navigation routes', () => {
    const groups = getNavigationGroups();
    const build = groups.find(group => group.id === 'build')!;
    const operate = groups.find(group => group.id === 'operate')!;
    expect(getVisibleWorkspaceShortcuts(build.items, 'contracts', true)).toHaveLength(build.items.length);
    expect(getVisibleWorkspaceShortcuts(operate.items, 'health', true)).toHaveLength(operate.items.length);
    expect(workspaceChrome).toContain('aria-expanded={expanded}');
    expect(workspaceChrome).toContain('aria-controls={shortcutsId}');
    expect(workspaceChrome).toContain('Show fewer');
  });
});

describe('Revenue Intelligence loading truthfulness', () => {
  it('rejects failed and incomplete revenue responses instead of rendering a healthy empty dashboard', () => {
    expect(revenueView).toContain('if (!intelRes.ok)');
    expect(revenueView).toContain('No figures were substituted.');
    expect(revenueView).toContain("status: 'unavailable'");
    expect(revenueView).not.toContain("status: 'healthy', warnings: []");
  });

  it('shows an explicit retry state when no successful revenue response exists', () => {
    expect(revenueView).toContain('Revenue performance unavailable');
    expect(revenueView).toContain('aria-live="polite"');
    expect(revenueView).toContain('The figures below are the last successfully loaded snapshot and may be stale.');
  });
});
