import { afterEach, describe, expect, it, vi } from 'vitest';
import { harvestRealBusinesses } from '../../src/lib/gemini';
import { searchTerritoryBusinesses } from '../../src/services/territorySearch';

vi.mock('../../src/lib/gemini', () => ({
  harvestRealBusinesses: vi.fn()
}));

const mockedHarvest = vi.mocked(harvestRealBusinesses);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.GEOAPIFY_API_KEY;
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.GOOGLE_PLACES_API_KEY;
});

describe('tenant-owned territory integrations', () => {
  it('uses the authenticated tenant Gemini and Google Maps credentials without exposing them in results', async () => {
    mockedHarvest.mockResolvedValue([{
      businessName: 'Prairie Heating',
      city: 'Winnipeg',
      serviceType: 'HVAC',
      address: '123 Main Street',
      websiteUrl: 'https://prairie-heating.example',
      phone: undefined,
      email: undefined,
      latitude: null,
      longitude: null,
      locationSource: null,
      googleRating: null,
      reviewCount: null,
      googleMapsUrl: null,
      reviews: [],
      reviewSource: null,
      sourceType: 'ai_discovery_unverified',
      verificationStatus: 'UNVERIFIED_STAGING',
      notes: 'Source details need review.'
    }]);

    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      places: [{
        id: 'places/example',
        displayName: { text: 'Prairie Heating' },
        formattedAddress: '123 Main Street, Winnipeg',
        location: { latitude: 49.8951, longitude: -97.1384 },
        rating: 4.6,
        userRatingCount: 23,
        googleMapsUri: 'https://maps.google.com/?q=prairie-heating',
        reviews: []
      }]
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await searchTerritoryBusinesses({
      city: 'Winnipeg',
      niche: 'HVAC',
      tenantCredentials: {
        gemini: 'tenant-gemini-secret',
        googleMaps: 'tenant-google-maps-secret'
      }
    });

    expect(mockedHarvest).toHaveBeenCalledWith(
      'Winnipeg',
      'HVAC',
      'gemini',
      20,
      { gemini: 'tenant-gemini-secret' }
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = fetchMock.mock.calls[0];
    expect(request[0]).toBe('https://places.googleapis.com/v1/places:searchText');
    expect((request[1] as RequestInit).headers).toMatchObject({
      'X-Goog-Api-Key': 'tenant-google-maps-secret'
    });
    expect(JSON.stringify(result)).not.toContain('tenant-google-maps-secret');
    expect(JSON.stringify(result)).not.toContain('tenant-gemini-secret');
    expect(result.results[0].googleRating).toBe(4.6);
    expect(result.results[0].reviewCount).toBe(23);
  });
});
