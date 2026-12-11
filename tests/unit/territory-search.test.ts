import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ToolContext } from '../../src/tools/types';

const mocks = vi.hoisted(() => ({
  getConnectorCredentials: vi.fn(),
  searchTerritoryBusinesses: vi.fn(),
}));

vi.mock('../../src/db/connectorCredentials', () => ({
  getConnectorCredentials: mocks.getConnectorCredentials,
}));

vi.mock('../../src/services/territorySearch', () => ({
  searchTerritoryBusinesses: mocks.searchTerritoryBusinesses,
}));

import { getConnectorCredentials } from '../../src/db/connectorCredentials';
import { searchTerritoryBusinesses } from '../../src/services/territorySearch';
import { territorySearchTool } from '../../src/tools/territorySearch';

const discoveryResult = {
  city: 'Kampala',
  niche: 'GENERAL CONTRACTORS',
  count: 0,
  providers: {
    discovery: 'Google Places Text Search',
    geocoding: 'not returned',
    reviews: 'not returned',
  },
  results: [],
  evidence: [],
  notMeasured: ['No listings were returned for this query.'],
};

function context(workspaceId: string): ToolContext {
  return {
    workspaceId,
    actor: { type: 'human', id: 'owner-1', permissions: [] },
    correlationId: 'correlation-1',
    idempotencyKey: 'territory-search-1',
    toolRunId: 'run-1',
    store: {} as ToolContext['store'],
    fetch: vi.fn() as unknown as ToolContext['fetch'],
    budget: {} as ToolContext['budget'],
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } as unknown as ToolContext['logger'],
    signal: new AbortController().signal,
    recordEvidence: vi.fn(),
  } as unknown as ToolContext;
}

describe('tenant-scoped territory search credentials', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getConnectorCredentials.mockResolvedValue({});
    mocks.searchTerritoryBusinesses.mockResolvedValue(discoveryResult);
  });

  it('loads the Google Maps key from the authenticated workspace vault', async () => {
    const workspaceContext = context('workspace-a');
    mocks.getConnectorCredentials.mockResolvedValue({ googleMaps: 'workspace-a-google-key' });

    const result = await territorySearchTool.run(
      { city: 'Kampala', niche: 'GENERAL CONTRACTORS', limit: 10 },
      workspaceContext,
    );

    expect(getConnectorCredentials).toHaveBeenCalledWith('workspace-a');
    expect(searchTerritoryBusinesses).toHaveBeenCalledWith(
      { city: 'Kampala', niche: 'GENERAL CONTRACTORS', limit: 10 },
      workspaceContext.fetch,
      'workspace-a-google-key',
    );
    expect(result.status).toBe('ok');
  });

  it('does not read or reuse another workspace credential', async () => {
    const workspaceContext = context('workspace-b');
    mocks.getConnectorCredentials.mockResolvedValue({ googleMaps: 'workspace-b-google-key' });

    await territorySearchTool.run(
      { city: 'Dallas', niche: 'ROOFING CONTRACTORS', limit: 15 },
      workspaceContext,
    );

    expect(getConnectorCredentials).toHaveBeenCalledTimes(1);
    expect(getConnectorCredentials).toHaveBeenCalledWith('workspace-b');
    expect(searchTerritoryBusinesses).toHaveBeenCalledWith(
      { city: 'Dallas', niche: 'ROOFING CONTRACTORS', limit: 15 },
      workspaceContext.fetch,
      'workspace-b-google-key',
    );
  });

  it('uses the deployment fallback when no workspace key is saved', async () => {
    const workspaceContext = context('workspace-no-key');
    mocks.getConnectorCredentials.mockResolvedValue({});

    await territorySearchTool.run(
      { city: 'Winnipeg', niche: 'PLUMBING CONTRACTORS', limit: 20 },
      workspaceContext,
    );

    expect(getConnectorCredentials).toHaveBeenCalledWith('workspace-no-key');
    expect(searchTerritoryBusinesses).toHaveBeenCalledWith(
      { city: 'Winnipeg', niche: 'PLUMBING CONTRACTORS', limit: 20 },
      workspaceContext.fetch,
      undefined,
    );
  });

  it('stops safely when the workspace credential vault cannot be read', async () => {
    mocks.getConnectorCredentials.mockRejectedValue(new Error('Credential vault unavailable'));

    const result = await territorySearchTool.run(
      { city: 'London', niche: 'HVAC CONTRACTORS', limit: 10 },
      context('workspace-a'),
    );

    expect(result).toMatchObject({
      status: 'unavailable',
      provider: 'Google Places',
      retryable: true,
      reason: 'Credential vault unavailable',
    });
    expect(searchTerritoryBusinesses).not.toHaveBeenCalled();
  });

  it('resolves provider configuration inside the workspace rather than requiring a global env key', () => {
    expect(territorySearchTool.dependencies[0]).toMatchObject({
      provider: 'Google Places',
      required: false,
      envVars: ['GOOGLE_MAPS_API_KEY', 'GOOGLE_PLACES_API_KEY'],
    });
  });
});
