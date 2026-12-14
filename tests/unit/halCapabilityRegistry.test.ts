import { describe, expect, it } from 'vitest';
import { getProviderCapabilityTools, HAL_CAPABILITY_REGISTRY } from '../../src/services/ai/capabilityRegistry';

describe('HAL capability registry', () => {
  it('exposes the territory import action while keeping territory search read-only', () => {
    const activeTools = getProviderCapabilityTools().map(tool => tool.name);
    expect(activeTools).toContain('hal_search_territory');
    expect(activeTools).toContain('hal_discover_and_import_territory');

    const search = HAL_CAPABILITY_REGISTRY.find(capability => capability.id === 'territory.search');
    const imported = HAL_CAPABILITY_REGISTRY.find(capability => capability.id === 'territory.import');
    expect(search?.risk).toBe('read_only');
    expect(imported?.risk).toBe('draft_write');
    expect(imported?.status).toBe('active');
  });

  it('does not expose the unavailable what-if simulation as an active provider tool', () => {
    const simulation = HAL_CAPABILITY_REGISTRY.find(capability => capability.id === 'finance.scenario.simulate');
    const activeTools = getProviderCapabilityTools().map(tool => tool.name);

    expect(simulation?.status).toBe('planned');
    expect(activeTools).not.toContain('hal_run_what_if_simulation');
  });
});
