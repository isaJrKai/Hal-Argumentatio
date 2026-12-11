import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EvidenceRecord, GuardedFetch, GuardedFetchResult } from '../../src/tools/types';
import { searchTerritoryBusinesses } from '../../src/services/territorySearch';

function fakeEvidence(): EvidenceRecord {
  return {
    id: 'evidence-11111111-1111-4111-8111-111111111111',
    workspaceId: 'workspace-a',
    toolRunId: 'run-11111111-1111-4111-8111-111111111111',
    source: 'google_places_text_search',
    endpoint: 'https://places.googleapis.com/v1/places:searchText',
    requestHash: 'a'.repeat(64),
    responseStatus: 200,
    responseHash: 'b'.repeat(64),
    observedAt: '2026-12-11T08:00:00.000Z',
    ttlSeconds: 86400,
    confidence: null,
  };
}

function makeGuardedFetch() {
  const evidence = fakeEvidence();
  const response: GuardedFetchResult = {
    status: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ places: [] }),
    evidence,
    evidenceRecords: [evidence],
    redirectChain: [],
  };
  const request = vi.fn(async (_url: string, _options?: { headers?: Record<string, string> }) => response);
  return { guardedFetch: { request } as unknown as GuardedFetch, request };
}

describe('Google Places territory discovery credentials', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prefers the authenticated workspace credential over a shared deployment key', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', 'shared-deployment-key');
    const { guardedFetch, request } = makeGuardedFetch();

    const result = await searchTerritoryBusinesses(
      { city: 'Kampala', niche: 'GENERAL CONTRACTORS', limit: 10 },
      guardedFetch,
      'workspace-a-google-key',
    );

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1]?.headers?.['X-Goog-Api-Key']).toBe('workspace-a-google-key');
    expect(result.providers.discovery).toBe('Google Places Text Search');
    expect(result.results).toEqual([]);
  });

  it('uses the deployment environment key only when no workspace key is available', async () => {
    vi.stubEnv('GOOGLE_PLACES_API_KEY', 'shared-fallback-key');
    const { guardedFetch, request } = makeGuardedFetch();

    await searchTerritoryBusinesses(
      { city: 'Dallas', niche: 'ROOFING CONTRACTORS', limit: 15 },
      guardedFetch,
    );

    expect(request.mock.calls[0][1]?.headers?.['X-Goog-Api-Key']).toBe('shared-fallback-key');
  });

  it('fails clearly without either a workspace or deployment key and makes no provider request', async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', '');
    vi.stubEnv('GOOGLE_PLACES_API_KEY', '');
    const { guardedFetch, request } = makeGuardedFetch();

    await expect(searchTerritoryBusinesses(
      { city: 'London', niche: 'HVAC CONTRACTORS', limit: 10 },
      guardedFetch,
    )).rejects.toThrow(/Google Places is not connected for this workspace/);

    expect(request).not.toHaveBeenCalled();
  });
});
