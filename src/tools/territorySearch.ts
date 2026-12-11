import { z } from 'zod';
import type { Claim, EvidenceRecord, ToolContext, ToolDefinition, ToolResult } from './types';
import { searchTerritoryBusinesses } from '../services/territorySearch';
import { getConnectorCredentials } from '../db/connectorCredentials';

const inputSchema = z.object({
  city: z.string().trim().min(1).max(160),
  niche: z.string().trim().min(1).max(120),
  limit: z.number().int().min(1).max(50).default(20),
});

const claimSchema = <T extends z.ZodTypeAny>(value: T) => z.object({
  value,
  evidenceIds: z.array(z.string().uuid()),
  asOf: z.string().datetime(),
  isEstimate: z.boolean(),
  method: z.string().optional(),
});

const candidateSchema = z.object({
  businessName: claimSchema(z.string()),
  city: claimSchema(z.string()),
  serviceType: claimSchema(z.string()),
  address: claimSchema(z.string().nullable()),
  websiteUrl: claimSchema(z.string().nullable()),
  phone: claimSchema(z.string().nullable()),
  latitude: claimSchema(z.number().nullable()),
  longitude: claimSchema(z.number().nullable()),
  locationSource: claimSchema(z.string().nullable()),
  googleRating: claimSchema(z.number().nullable()),
  reviewCount: claimSchema(z.number().int().nullable()),
  googleMapsUrl: claimSchema(z.string().nullable()),
  sourceType: claimSchema(z.literal('google_places')),
  verificationStatus: claimSchema(z.literal('UNVERIFIED_STAGING')),
  confidence: claimSchema(z.number().nullable()),
  placeId: claimSchema(z.string()),
  businessStatus: claimSchema(z.string().nullable()),
  primaryType: claimSchema(z.string().nullable()),
  groundingEvidence: z.record(z.string(), z.unknown()),
});

const outputSchema = z.object({
  observedAt: z.string().datetime(),
  city: z.string(),
  niche: z.string(),
  count: claimSchema(z.number().int().nonnegative()),
  providers: z.object({
    discovery: z.string(),
    geocoding: z.string(),
    reviews: z.string(),
  }),
  results: z.array(candidateSchema),
  notMeasured: z.array(z.string()),
});

export type TerritorySearchToolOutput = z.infer<typeof outputSchema>;

function makeClaim<T>(value: T, evidenceIds: string[], asOf: string): Claim<T> {
  return { value, evidenceIds, asOf, isEstimate: false };
}

function candidateToOutput(
  candidate: Awaited<ReturnType<typeof searchTerritoryBusinesses>>['results'][number],
  observedAt: string,
) {
  const ev = candidate.evidenceIds;
  return {
    businessName: makeClaim(candidate.businessName, ev, observedAt),
    city: makeClaim(candidate.city, ev, observedAt),
    serviceType: makeClaim(candidate.serviceType, ev, observedAt),
    address: makeClaim(candidate.address, ev, observedAt),
    websiteUrl: makeClaim(candidate.websiteUrl, ev, observedAt),
    phone: makeClaim(candidate.phone, ev, observedAt),
    latitude: makeClaim(candidate.latitude, ev, observedAt),
    longitude: makeClaim(candidate.longitude, ev, observedAt),
    locationSource: makeClaim(candidate.locationSource, ev, observedAt),
    googleRating: makeClaim(candidate.googleRating, ev, observedAt),
    reviewCount: makeClaim(candidate.reviewCount, ev, observedAt),
    googleMapsUrl: makeClaim(candidate.googleMapsUrl, ev, observedAt),
    sourceType: makeClaim(candidate.sourceType, ev, observedAt),
    verificationStatus: makeClaim(candidate.verificationStatus, ev, observedAt),
    confidence: makeClaim(candidate.confidence, [], observedAt),
    placeId: makeClaim(candidate.placeId, ev, observedAt),
    businessStatus: makeClaim(candidate.businessStatus, ev, observedAt),
    primaryType: makeClaim(candidate.primaryType, ev, observedAt),
    groundingEvidence: candidate.groundingEvidence,
  };
}

export const territorySearchTool: ToolDefinition<z.infer<typeof inputSchema>, TerritorySearchToolOutput> = {
  id: 'territory_search',
  version: 1,
  name: 'Territory business search',
  description: 'Searches Google Places for public business listings, coordinates, ratings and review counts. Results remain UNVERIFIED_STAGING until a human reviews them; missing provider fields remain null.',
  truthMode: 'measured',
  capability: 'tool.territory_search.run',
  risk: 'read',
  requiresApproval: false,
  category: 'territory',
  inputSchema,
  outputSchema,
  limits: {
    timeoutMs: 30_000,
    maxAttempts: 1,
    maxConcurrency: 8,
    rateLimitPerMinute: 12,
    maxCostUnits: 3,
  },
  cache: { enabled: true, ttlSeconds: 86_400, keyFields: ['city', 'niche', 'limit'] },
  dependencies: [{
    provider: 'Google Places',
    // The key is normally read from the authenticated workspace vault. A
    // deployment-level environment key is only a shared fallback.
    required: false,
    envVars: ['GOOGLE_MAPS_API_KEY', 'GOOGLE_PLACES_API_KEY'],
  }],
  async run(input, context: ToolContext): Promise<ToolResult<TerritorySearchToolOutput>> {
    let discovered;
    try {
      // Connector credentials are decrypted only for the authenticated
      // workspace. They are never returned to the browser or shared with
      // another tenant.
      const credentials = await getConnectorCredentials(context.workspaceId);
      discovered = await searchTerritoryBusinesses(input, context.fetch, credentials.googleMaps);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Territory search failed.';
      return {
        status: 'unavailable',
        provider: 'Google Places',
        reason,
        retryable: !/not connected for this workspace/i.test(reason),
      };
    }
    const evidence: EvidenceRecord[] = discovered.evidence;
    const observedAt = new Date().toISOString();
    const output: TerritorySearchToolOutput = {
      observedAt,
      city: discovered.city,
      niche: discovered.niche,
      count: makeClaim(discovered.count, evidence.map((item) => item.id), observedAt),
      providers: discovered.providers,
      results: discovered.results.map((candidate) => candidateToOutput(candidate, observedAt)),
      notMeasured: discovered.notMeasured,
    };
    return {
      status: 'ok',
      output,
      evidence,
      costUnits: evidence.length,
      partial: discovered.notMeasured.map((message) => ({
        code: 'NOT_MEASURED',
        message,
        provider: 'Google Places',
      })),
    };
  },
};

export function presentTerritorySearch(output: TerritorySearchToolOutput) {
  return {
    city: output.city,
    niche: output.niche,
    count: output.count.value,
    providers: output.providers,
    results: output.results.map((candidate) => ({
      businessName: candidate.businessName.value,
      city: candidate.city.value,
      serviceType: candidate.serviceType.value,
      address: candidate.address.value,
      websiteUrl: candidate.websiteUrl.value,
      phone: candidate.phone.value,
      latitude: candidate.latitude.value,
      longitude: candidate.longitude.value,
      locationSource: candidate.locationSource.value,
      googleRating: candidate.googleRating.value,
      reviewCount: candidate.reviewCount.value,
      googleMapsUrl: candidate.googleMapsUrl.value,
      reviews: [],
      reviewSource: candidate.googleRating.value !== null || candidate.reviewCount.value !== null ? 'Google Places' : null,
      sourceType: 'google_places',
      verificationStatus: 'UNVERIFIED_STAGING',
      isSynthetic: false,
      placeId: candidate.placeId.value,
      notes: 'Google Places listing. Human verification is required before outreach.',
      groundingEvidence: candidate.groundingEvidence,
    })),
    notMeasured: output.notMeasured,
  };
}
