import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const topbar = readFileSync(path.join(root, 'src/components/TopTelemetryBar.tsx'), 'utf8');
const inspector = readFileSync(path.join(root, 'src/components/RightInspector.tsx'), 'utf8');
const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const navigation = readFileSync(path.join(root, 'src/app/navigation.ts'), 'utf8');

describe('HAL calm workspace shell', () => {
  it('keeps primary navigation in one place instead of duplicating a second top ribbon', () => {
    expect(topbar).not.toContain('topNavTabs');
    expect(topbar).not.toContain('hal-primary-workspace-tabs');
    expect(topbar).toContain('workspace-territory');
    for (const group of ['Home', 'Find', 'Engage', 'Build', 'Deliver', 'Operate']) expect(navigation).toContain(`group: '${group}'`);
    expect(app).toContain('<WorkspaceHeader');
  });

  it('does not advertise simulated Hermes actions as completed capabilities', () => {
    expect(inspector).not.toContain('handleHermesEnhance');
    expect(inspector).not.toContain('Simulate or call real Hermes endpoint');
    expect(inspector).not.toContain('Hermes generated a custom pitch angle');
    expect(inspector).not.toContain('Draft Cold Pitch (Outreach)');
    expect(inspector).not.toContain('Generate High-Speed Lander');
  });

  it('keeps the inspector contextual and only rendered when opened', () => {
    expect(inspector).toContain('if (!inspectorState.isOpen)');
    expect(inspector).toContain('return null');
    expect(app).toContain('<RightInspector />');
  });

  it('keeps text selectable in the application workspace', () => {
    const shell = app.slice(app.indexOf('h-[100dvh]'), app.indexOf('h-[100dvh]') + 400);
    expect(shell).not.toContain('select-none');
    expect(app).not.toContain('select-none');
    expect(topbar).not.toContain('select-none');
    expect(inspector).not.toContain('select-none');
  });
});
