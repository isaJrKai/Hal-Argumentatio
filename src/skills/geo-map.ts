import { Skill } from './types';
import { and, eq, ilike } from 'drizzle-orm';
import { db as pgDb } from '../db/index.ts';
import { leads as leadsTable } from '../db/schema.ts';

export const geoMapSkill: Skill = {
  id: 'geo_map',
  name: 'Territory Map Visualizer',
  description: 'Lists workspace leads and shows map pins only when real, provider-verified coordinates have been stored. This legacy view does not geocode leads.',
  category: 'geo',
  icon: 'Map',
  inputs: [
    {
      name: 'city',
      label: 'Target City',
      type: 'string',
      required: true,
      defaultValue: 'Winnipeg',
    }
  ],
  execute: async (inputs, contractorId) => {
    const city = String(inputs.city || '').trim();
    if (!city) throw new Error('A target city is required.');

    // Keep the existing workspace filter. The current leads table has no
    // persisted latitude/longitude columns, so no lead may be plotted here.
    const filters = [
      eq(leadsTable.contractorId, contractorId),
      ilike(leadsTable.city, city),
    ];
    const filteredLeads = await pgDb.select({
      id: leadsTable.id,
      businessName: leadsTable.businessName,
      ownerName: leadsTable.ownerName,
      city: leadsTable.city,
      serviceType: leadsTable.niche,
      googleRating: leadsTable.googleRating,
      reviewCount: leadsTable.reviewCount,
      seoScore: leadsTable.seoScore,
      performanceScore: leadsTable.performanceScore,
      sslStatus: leadsTable.sslStatus,
      urgencyScore: leadsTable.urgencyScore,
      predictedLtvUsd: leadsTable.predictedLtv,
      status: leadsTable.status,
    }).from(leadsTable).where(and(...filters));

    const mappedLeads = filteredLeads.map((lead) => ({
      id: lead.id,
      businessName: lead.businessName,
      ownerName: lead.ownerName,
      // Phone and email remain encrypted in PostgreSQL and are not exposed.
      city: lead.city,
      serviceType: lead.serviceType,
      googleRating: lead.googleRating,
      reviewCount: lead.reviewCount,
      seoScore: lead.seoScore,
      performanceScore: lead.performanceScore,
      sslStatus: lead.sslStatus,
      urgencyScore: lead.urgencyScore,
      predictedLtvUsd: lead.predictedLtvUsd,
      status: lead.status,
      coords: null,
      locationStatus: 'not_geocoded' as const,
    }));

    return {
      success: true,
      city,
      center: null,
      leads: mappedLeads,
      message: mappedLeads.length === 0
        ? `No workspace leads were found for ${city}.`
        : `Loaded ${mappedLeads.length} leads for ${city}. Stored coordinates are unavailable, so no map pins are displayed.`,
      notMeasured: ['Lead coordinates', 'Spatial clusters'],
    };
  }
};
