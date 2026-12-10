import { describe, expect, it } from 'vitest';
import { truthCheckSkill } from '../../src/siteBuilder/truthCheck';
import { executeBuilderSkill } from '../../src/siteBuilder/runtime';
import type { SkillContext } from '../../src/siteBuilder/types';

const context: SkillContext = {
  workspaceId: 'truth-workspace',
  requestId: 'truth-1',
  profile: {
    workspaceId: 'truth-workspace',
    legalName: 'Kampala Drain Services Limited',
    displayName: 'Kampala Drain Services',
    trade: 'plumbing',
    primaryCity: 'Kampala',
    serviceAreas: ['Ntinda', 'Bukoto'],
    services: [{ id: 'drains', name: 'Drain clearing', slug: 'drain-clearing' }],
    phoneE164: '+256700000001',
    whatsappE164: '+256700000002',
    email: 'hello@example.test',
    yearsInBusiness: null,
    licenceNumber: null,
    insured: null,
    googleRating: null,
    googleReviewCount: null,
    guaranteeText: null,
    currency: 'UGX',
    tone: 'plain_reassuring',
    hours: { monday: '08:00-17:00' },
  },
  proofAssets: [],
};

describe('section-scoped truth check', () => {
  it('passes profile-bound business identity, services, areas and contact claims', async () => {
    const result = await executeBuilderSkill(truthCheckSkill, {
      sections: [{
        id: 'hero',
        type: 'hero',
        copy: [
          'Kampala Drain Services provides Drain clearing in Kampala. Call +256700000001.',
        ],
        claims: [
          { kind: 'business_name', text: 'Kampala Drain Services', valueJson: 'Kampala Drain Services' },
          { kind: 'service', text: 'Drain clearing', valueJson: 'Drain clearing', sourceId: 'drains' },
          { kind: 'service_area', text: 'in Kampala', valueJson: 'Kampala' },
          { kind: 'phone', text: '+256700000001', valueJson: '+256700000001' },
        ],
      }],
    }, context);
    expect(result.allPassed).toBe(true);
    expect(result.regenerateSectionIds).toEqual([]);
  });

  it('rejects a fabricated licensed claim without a profile value and verified evidence', async () => {
    const result = await executeBuilderSkill(truthCheckSkill, {
      sections: [{
        id: 'trust',
        type: 'trust_bar',
        copy: ['We are fully licensed and ready to help.'],
        claims: [],
      }],
    }, context);
    expect(result.allPassed).toBe(false);
    expect(result.regenerateSectionIds).toEqual(['trust']);
    expect(result.sectionResults[0].failedClaims.some((item) => item.kind === 'licence')).toBe(true);
  });

  it('rejects invented job counts, ratings and prices', async () => {
    const result = await executeBuilderSkill(truthCheckSkill, {
      sections: [{
        id: 'hero',
        type: 'hero',
        copy: ['Rated 5 stars with 500 jobs completed. Call today for UGX 80,000.'],
        claims: [],
      }],
    }, context);
    expect(result.allPassed).toBe(false);
    expect(result.sectionResults[0].failedClaims.map((item) => item.kind))
      .toEqual(expect.arrayContaining(['google_rating', 'business_metric', 'price']));
  });

  it('validates insurance and rating claims against exact verified evidence', async () => {
    const profile: SkillContext = {
      ...context,
      profile: { ...context.profile, insured: true, googleRating: 4.8, googleReviewCount: 120 },
      proofAssets: [
        {
          id: 'insurance-evidence',
          workspaceId: context.workspaceId,
          kind: 'insurance',
          verified: true,
          source: 'manual_verified',
          evidenceUrl: 'https://evidence.example.test/insurance.pdf',
        },
        {
          id: 'google-rating',
          workspaceId: context.workspaceId,
          kind: 'review',
          verified: true,
          source: 'google',
          valueJson: { googleRating: 4.8, googleReviewCount: 120 },
        },
      ],
    };
    const valid = await executeBuilderSkill(truthCheckSkill, {
      sections: [{
        id: 'trust',
        type: 'trust_bar',
        copy: ['The business is insured and rated 4.8 stars with 120 reviews.'],
        claims: [
          { kind: 'insurance', text: 'insured', valueJson: true, evidenceAssetIds: ['insurance-evidence'] },
          { kind: 'google_rating', text: '4.8 stars', valueJson: 4.8, evidenceAssetIds: ['google-rating'] },
          { kind: 'review_count', text: '120 reviews', valueJson: 120, evidenceAssetIds: ['google-rating'] },
        ],
      }],
    }, profile);
    expect(valid.allPassed).toBe(true);
  });

  it('regenerates only sections that fail, leaving unrelated sections untouched', async () => {
    const result = await executeBuilderSkill(truthCheckSkill, {
      sections: [
        {
          id: 'good-hero',
          type: 'hero',
          copy: ['Kampala Drain Services offers Drain clearing in Kampala.'],
          claims: [
            { kind: 'business_name', text: 'Kampala Drain Services', valueJson: 'Kampala Drain Services' },
            { kind: 'service', text: 'Drain clearing', valueJson: 'Drain clearing', sourceId: 'drains' },
            { kind: 'service_area', text: 'in Kampala', valueJson: 'Kampala' },
          ],
        },
        {
          id: 'bad-reviews',
          type: 'reviews',
          copy: ['Trusted by 500 customers.'],
          claims: [],
        },
      ],
    }, context);
    expect(result.regenerateSectionIds).toEqual(['bad-reviews']);
    expect(result.sectionResults.find((item) => item.sectionId === 'good-hero')?.passed).toBe(true);
  });

  it('does not invent a years-in-business claim when the profile field is null', async () => {
    const result = await executeBuilderSkill(truthCheckSkill, {
      sections: [{
        id: 'about',
        type: 'about',
        copy: ['Learn about our local plumbing services.'],
        claims: [],
      }],
    }, context);
    expect(result.allPassed).toBe(true);
  });
});
