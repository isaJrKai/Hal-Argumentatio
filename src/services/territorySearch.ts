import type { GuardedFetch, GuardedFetchResult } from '../tools/types';
import { harvestRealBusinesses } from '../lib/gemini';

export interface TerritoryBusinessResult {
  businessName: string;
  city: string;
  serviceType: string;
  address: string | null;
  websiteUrl: string | null;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  locationSource: 'Google Places' | null;
  googleRating: number | null;
  reviewCount: number | null;
  googleMapsUrl: string | null;
  reviews: Array<{ rating: number; text: string; authorName?: string; relativeTime?: string }>;
  reviewSource: 'Google Places' | null;
  sourceType: 'google_places';
  verificationStatus: 'UNVERIFIED_STAGING';
  isSynthetic: false;
  placeId: string;
  businessStatus: string | null;
  primaryType: string | null;
  confidence: null;
  notes: string;
  groundingEvidence: Record<string, unknown>;
  evidenceIds: string[];
}

export interface TerritorySearchResult {
  city: string;
  niche: string;
  count: number;
  providers: {
    discovery: string;
    geocoding: string;
    reviews: string;
  };
  results: TerritoryBusinessResult[];
  evidence: GuardedFetchResult['evidenceRecords'];
  notMeasured: string[];
}

interface PlacesPayload {
  places?: unknown;
  nextPageToken?: unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

const normalizeName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Google Places Text Search is the source of prospect identity. This service
 * never fabricates missing business data and never substitutes a model result
 * when a configured Places credential fails.
 */
type TenantDiscoveryInput = {
  city: string;
  niche: string;
  limit?: number;
  preferredAI?: string;
  tenantCredentials?: { gemini?: string; googleMaps?: string };
};

type TenantDiscoveryResult = {
  city: string;
  niche: string;
  count: number;
  providers: { discovery: string; geocoding: string; reviews: string };
  results: Array<Record<string, unknown>>;
};

export function searchTerritoryBusinesses(input: TenantDiscoveryInput): Promise<TenantDiscoveryResult>;
export function searchTerritoryBusinesses(
  input: { city: string; niche: string; limit?: number },
  guardedFetch: GuardedFetch,
  tenantGoogleMapsCredential?: string,
): Promise<TerritorySearchResult>;
export async function searchTerritoryBusinesses(
  input: TenantDiscoveryInput,
  guardedFetch?: GuardedFetch,
  tenantGoogleMapsCredential?: string,
): Promise<TerritorySearchResult | TenantDiscoveryResult> {
  if (!guardedFetch) {
    const city = String(input.city || '').trim();
    const niche = String(input.niche || '').trim();
    if (!city || !niche) throw new Error('A city/territory and business type are required.');
    if (city.length > 160 || niche.length > 120) throw new Error('Search terms exceed the allowed length.');
    const limit = Math.min(50, Math.max(1, Math.floor(Number(input.limit) || 20)));
    const candidates = await harvestRealBusinesses(
      city, niche,
      input.preferredAI || (input.tenantCredentials?.gemini ? 'gemini' : undefined),
      limit,
      { gemini: input.tenantCredentials?.gemini }
    );
    const mapsKey = input.tenantCredentials?.googleMaps?.trim()
      || process.env.GOOGLE_MAPS_API_KEY?.trim()
      || process.env.GOOGLE_PLACES_API_KEY?.trim();
    const results = await Promise.all(candidates.slice(0, limit).map(async candidate => {
      let place: any = null;
      if (mapsKey) {
        const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': mapsKey,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.googleMapsUri,places.reviews'
          },
          body: JSON.stringify({ textQuery: `${candidate.businessName}, ${city}`, pageSize: 3 }),
          signal: AbortSignal.timeout(10_000)
        });
        if (!response.ok) throw new Error(`Google Places lookup failed (${response.status}).`);
        const payload = await response.json() as any;
        const target = normalizeName(candidate.businessName);
        place = (Array.isArray(payload.places) ? payload.places : []).find((item: any) => {
          const name = normalizeName(String(item.displayName?.text || ''));
          return name === target || name.includes(target) || target.includes(name);
        }) || null;
      }
      const location = place?.location;
      return {
        businessName: candidate.businessName,
        city: candidate.city || city,
        serviceType: candidate.serviceType || niche,
        address: place?.formattedAddress || candidate.address || null,
        websiteUrl: candidate.websiteUrl || null,
        phone: candidate.phone || null,
        email: candidate.email || null,
        latitude: Number.isFinite(Number(location?.latitude)) ? Number(location.latitude) : null,
        longitude: Number.isFinite(Number(location?.longitude)) ? Number(location.longitude) : null,
        locationSource: location ? 'Google Places' : null,
        googleRating: Number.isFinite(Number(place?.rating)) ? Number(place.rating) : null,
        reviewCount: Number.isFinite(Number(place?.userRatingCount)) ? Number(place.userRatingCount) : null,
        googleMapsUrl: place?.googleMapsUri || null,
        reviews: [],
        reviewSource: place ? 'Google Places' : null,
        sourceType: candidate.sourceType || 'ai_discovery_unverified',
        verificationStatus: 'UNVERIFIED_STAGING',
        isSynthetic: false,
        notes: candidate.notes || 'Discovery candidate requires human verification.',
        groundingEvidence: candidate.groundingEvidence || {}
      };
    }));
    return {
      city, niche, count: results.length,
      providers: {
        discovery: 'Gemini Google Search grounding',
        geocoding: results.some(item => item.locationSource) ? 'Google Places' : 'not configured',
        reviews: results.some(item => item.reviewSource) ? 'Google Places' : 'not configured'
      },
      results
    };
  }
  const city = input.city.trim();
  const niche = input.niche.trim();
  if (!city || !niche) throw new Error('A city/territory and business type are required.');
  if (city.length > 160 || niche.length > 120) throw new Error('Search terms exceed the allowed length.');

  const requestedLimit = Math.min(50, Math.max(1, Math.floor(Number(input.limit) || 20)));
  // Prefer the authenticated workspace's encrypted credential. Deployment
  // environment keys remain a shared fallback for managed installations.
  const apiKey = tenantGoogleMapsCredential?.trim()
    || process.env.GOOGLE_MAPS_API_KEY?.trim()
    || process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) throw new Error('Google Places is not connected for this workspace. Save a Google Maps Platform key in Settings → Connections, then retry.');

  const evidence: GuardedFetchResult['evidenceRecords'] = [];
  const deduplicated = new Map<string, TerritoryBusinessResult>();
  let nextPageToken: string | null = null;
  let pagesFetched = 0;

  while (deduplicated.size < requestedLimit && pagesFetched < 3) {
    if (pagesFetched > 0) await new Promise((resolve) => setTimeout(resolve, 2_000));
    const body: Record<string, unknown> = {
      textQuery: `${niche} in ${city}`,
      pageSize: Math.min(20, requestedLimit - deduplicated.size),
      languageCode: 'en',
      ...(nextPageToken ? { pageToken: nextPageToken } : {}),
    };
    const response = await guardedFetch.request('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': [
          'places.id',
          'places.displayName',
          'places.formattedAddress',
          'places.location',
          'places.rating',
          'places.userRatingCount',
          'places.googleMapsUri',
          'places.websiteUri',
          'places.nationalPhoneNumber',
          'places.primaryTypeDisplayName',
          'places.businessStatus',
        ].join(','),
      },
      body: JSON.stringify(body),
      timeoutMs: 10_000,
      maxBytes: 2 * 1024 * 1024,
      ttlSeconds: 86_400,
      source: 'google_places_text_search',
    });

    pagesFetched += 1;
    evidence.push(...response.evidenceRecords);
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Google Places Text Search failed with HTTP ${response.status}; no substitute listings were used.`);
    }

    let payload: PlacesPayload;
    try {
      payload = JSON.parse(response.body) as PlacesPayload;
    } catch {
      throw new Error('Google Places returned a response that was not valid JSON.');
    }
    const places = Array.isArray(payload.places) ? payload.places : [];
    const pageEvidenceIds = response.evidenceRecords.map((record) => record.id);

    for (const rawPlace of places) {
      if (!isObject(rawPlace)) continue;
      const placeId = nonEmptyString(rawPlace.id);
      const displayName = isObject(rawPlace.displayName)
        ? nonEmptyString(rawPlace.displayName.text)
        : null;
      if (!placeId || !displayName || deduplicated.has(placeId)) continue;

      const location = isObject(rawPlace.location) ? rawPlace.location : {};
      const latitude = finiteNumber(location.latitude);
      const longitude = finiteNumber(location.longitude);
      const hasCoordinates = latitude !== null && longitude !== null
        && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
      const businessStatus = nonEmptyString(rawPlace.businessStatus);
      const primaryType = isObject(rawPlace.primaryTypeDisplayName)
        ? nonEmptyString(rawPlace.primaryTypeDisplayName.text)
        : nonEmptyString(rawPlace.primaryTypeDisplayName);
      const rating = finiteNumber(rawPlace.rating);
      const reviewCount = finiteNumber(rawPlace.userRatingCount);
      const mapsUrl = nonEmptyString(rawPlace.googleMapsUri);

      deduplicated.set(placeId, {
        businessName: displayName,
        city,
        serviceType: niche,
        address: nonEmptyString(rawPlace.formattedAddress),
        websiteUrl: nonEmptyString(rawPlace.websiteUri),
        phone: nonEmptyString(rawPlace.nationalPhoneNumber),
        latitude: hasCoordinates ? latitude : null,
        longitude: hasCoordinates ? longitude : null,
        locationSource: hasCoordinates ? 'Google Places' : null,
        googleRating: rating !== null && rating >= 0 && rating <= 5 ? rating : null,
        reviewCount: reviewCount !== null && reviewCount >= 0 ? Math.floor(reviewCount) : null,
        googleMapsUrl: mapsUrl,
        reviews: [],
        reviewSource: rating !== null || reviewCount !== null ? 'Google Places' : null,
        sourceType: 'google_places',
        verificationStatus: 'UNVERIFIED_STAGING',
        isSynthetic: false,
        placeId,
        businessStatus,
        primaryType,
        confidence: null,
        notes: 'Google Places listing. Human verification is required before outreach.',
        groundingEvidence: {
          source: 'Google Places Text Search',
          provider: 'Google Places',
          placeId,
          evidenceIds: pageEvidenceIds,
          observedAt: response.evidence.observedAt,
          locationSource: hasCoordinates ? 'Google Places' : null,
          googleMapsUrl: mapsUrl,
          businessStatus,
          primaryType,
        },
        evidenceIds: pageEvidenceIds,
      });
    }

    nextPageToken = nonEmptyString(payload.nextPageToken);
    if (!nextPageToken || places.length === 0) break;
  }

  const results = [...deduplicated.values()].slice(0, requestedLimit);
  const notMeasured: string[] = [
    'A numerical relevance/confidence score is not supplied by Google Places Text Search.',
    'Review text and author details were not requested or collected.',
    'Business identity remains UNVERIFIED_STAGING until a human checks the listing.',
  ];
  if (results.some((item) => item.latitude === null || item.longitude === null)) {
    notMeasured.push('Coordinates are unavailable for one or more listings; those listings must not be plotted.');
  }
  if (results.some((item) => item.googleRating === null || item.reviewCount === null)) {
    notMeasured.push('Rating or review-count fields were not returned for one or more listings; missing values remain null.');
  }

  return {
    city,
    niche,
    count: results.length,
    providers: {
      discovery: 'Google Places Text Search',
      geocoding: results.some((item) => item.locationSource === 'Google Places') ? 'Google Places' : 'not returned',
      reviews: results.some((item) => item.reviewSource === 'Google Places') ? 'Google Places' : 'not returned',
    },
    results,
    evidence,
    notMeasured,
  };
}
