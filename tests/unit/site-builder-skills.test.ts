import { describe, expect, it } from 'vitest';
import { buildHomeServiceSectionDraft } from '../../src/siteBuilder/pipeline';
import { bindBusinessProfileTokens } from '../../src/siteBuilder/bindings';
import { executeBuilderSkill } from '../../src/siteBuilder/runtime';
import { BuilderSkillAcceptanceError } from '../../src/siteBuilder/types';
import {
  getAllBuilderSkills,
  getBuilderSkill,
  runRegisteredBuilderSkill,
} from '../../src/siteBuilder/registry';
import {
  homeServiceHeroSkill,
  serviceAreaSkill,
  guaranteeSkill,
  serviceFootprintSkill,
} from '../../src/siteBuilder/sectionSkills';
import type { SkillContext } from '../../src/siteBuilder/types';
import { TRADE_TEMPLATES } from '../../src/components/landing/templates';
import { renderHomeServiceSkillPreview } from '../../src/siteBuilder/legacyRendererAdapter';

const baseContext: SkillContext = {
  workspaceId: 'workspace-a',
  requestId: 'request-a',
  profile: {
    workspaceId: 'workspace-a',
    legalName: 'Kampala Drain Services Limited',
    displayName: 'Kampala Drain Services',
    trade: 'plumbing',
    primaryCity: 'Kampala',
    serviceAreas: ['Ntinda', 'Bukoto'],
    services: [
      { id: 'service-drains', name: 'Blocked drain clearing', slug: 'blocked-drain-clearing' },
      { id: 'service-leaks', name: 'Leak repairs', slug: 'leak-repairs' },
    ],
    phoneE164: '+256700000001',
    whatsappE164: null,
    email: 'hello@example.test',
    hoursSummary: null,
    yearsInBusiness: null,
    licenceNumber: null,
    insured: null,
    googleRating: 4.8,
    googleReviewCount: 23,
    guaranteeText: null,
    currency: 'UGX',
    tone: 'plain_reassuring',
  },
  proofAssets: [
    {
      id: 'review-unverified',
      workspaceId: 'workspace-a',
      kind: 'review',
      statement: 'A review that has not been checked.',
      verified: false,
      source: 'imported',
    },
    {
      id: 'licence-unverified',
      workspaceId: 'workspace-a',
      kind: 'licence',
      statement: 'Unverified licence upload.',
      verified: false,
      source: 'imported',
    },
    {
      id: 'review-verified',
      workspaceId: 'workspace-a',
      kind: 'review',
      statement: 'A customer review with verified source evidence.',
      valueJson: { rating: 4.8, reviewCount: 23, reviewerName: 'Verified customer', stars: 5 },
      verified: true,
      source: 'google',
    },
    {
      id: 'award-verified',
      workspaceId: 'workspace-a',
      kind: 'award',
      statement: 'Award evidence.',
      verified: true,
      source: 'manual_verified',
      evidenceUrl: 'https://example.test/evidence/award',
    },
    {
      id: 'photo-verified',
      workspaceId: 'workspace-a',
      kind: 'photo',
      verified: true,
      source: 'contractor_upload',
    },
  ],
};

describe('home-service builder skill contracts', () => {
  it('registers the complete Tier 3 section catalogue and forbids fact generation', () => {
    const ids = getAllBuilderSkills().map((skill) => skill.id);
    expect(ids).toEqual(expect.arrayContaining([
      'skill.section.hero.home_service',
      'skill.section.services_grid',
      'skill.section.service_detail',
      'skill.section.service_area',
      'skill.section.trust_bar',
      'skill.section.reviews',
      'skill.section.about',
      'skill.section.guarantee',
      'skill.section.faq',
      'skill.section.booking',
      'skill.section.service_footprint',
      'skill.section.cta_band',
      'skill.section.footer',
    ]));
    expect(getAllBuilderSkills().every((skill) => skill.mayStateFacts === false)).toBe(true);
  });

  it('keeps facts as tokens until the explicit profile-binding stage', async () => {
    const hero = await runRegisteredBuilderSkill(
      'skill.section.hero.home_service',
      {},
      baseContext,
    ) as { headlineTemplate: string; subheadlineTemplate: string; primaryCtaLabel: string };

    expect(hero.headlineTemplate).toBe('{primaryService} in {primaryCity}');
    expect(hero.headlineTemplate).not.toContain('Kampala');
    expect(bindBusinessProfileTokens(hero.headlineTemplate, baseContext.profile))
      .toBe('Blocked drain clearing in Kampala');
    expect(hero.primaryCtaLabel).toBe('Request a quote');
  });

  it('composes all section drafts using profile facts and verified evidence only', async () => {
    const draft = await buildHomeServiceSectionDraft(baseContext);

    expect(draft.hero.headline).toBe('Blocked drain clearing in Kampala');
    expect(draft.services.items).toHaveLength(2);
    expect(draft.services.items[0]).toMatchObject({
      sourceServiceId: 'service-drains',
      title: 'Blocked drain clearing',
      href: '/services/blocked-drain-clearing',
    });
    expect(draft.serviceDetails).toHaveLength(2);
    expect(draft.serviceAreas.map((area) => area.title)).toEqual([
      'Blocked drain clearing in Ntinda',
      'Blocked drain clearing in Bukoto',
    ]);
    expect(draft.trust.licenceProofAssetId).toBeNull();
    expect(draft.trust.ratingProofAssetId).toBe('review-verified');
    expect(draft.trust.publicProofAssetIds).toEqual(['award-verified']);
    expect(draft.reviews.visibleReviewIds).toEqual(['review-verified']);
    expect(draft.guarantee.visible).toBe(false);
    expect(draft.guarantee.text).toBeNull();
    expect(draft.faqs.every((faq) => faq.answer === null && faq.state === 'needs_input')).toBe(true);
    expect(draft.booking.primaryChannel).toBe('phone');
    expect(draft.footprint.areas).toEqual(['Ntinda', 'Bukoto']);
    expect(draft.footer.serviceLinks).toHaveLength(2);
  });

  it('feeds governed section output through the existing HTML renderer without demo claims', async () => {
    const template = JSON.parse(JSON.stringify(TRADE_TEMPLATES.plumbing));
    const preview = await renderHomeServiceSkillPreview(template, baseContext);

    expect(preview.config.contractorId).toBe('workspace-a');
    expect(preview.config.businessName).toBe('Kampala Drain Services');
    expect(preview.config.sections.hero.headline).toBe('Blocked drain clearing in Kampala');
    expect(preview.config.sections.hero.heroImageUrl).toBe('');
    expect(preview.config.sections.services.items.map((item) => item.title)).toEqual([
      'Blocked drain clearing',
      'Leak repairs',
    ]);
    expect(preview.config.sections.trust_bar.badges.map((badge) => badge.title)).toContain('4.8 / 5.0');
    expect(preview.config.sections.trust_bar.badges.map((badge) => badge.title)).not.toContain('Licensed');
    expect(preview.config.sections.reviews.items).toHaveLength(1);
    expect(preview.config.sections.reviews.items[0].name).toBe('Verified customer');
    expect(preview.config.sections.guarantee.active).toBe(false);
    expect(preview.config.sections.faq.active).toBe(false);
    expect(preview.config.sections.pricing_packages?.active).toBe(false);
    expect(preview.config.licenseNumber).toBe('');
    expect(preview.html).toContain('Blocked drain clearing in Kampala');
    expect(preview.html).not.toContain('APEX PLUMBING');
    expect(preview.html).not.toContain('Master Trade License');
    expect(preview.html).not.toContain('12,000+');
    expect(preview.html).not.toContain('Business address not provided');
    expect(preview.html).not.toContain('Business • </p>');
  });

  it('refuses to render a template owned by another workspace', async () => {
    const template = JSON.parse(JSON.stringify(TRADE_TEMPLATES.plumbing));
    template.contractorId = 'workspace-b';
    await expect(renderHomeServiceSkillPreview(template, baseContext))
      .rejects.toThrow(/another workspace/);
  });

  it('rejects missing required profile facts rather than guessing', async () => {
    const incomplete: SkillContext = {
      ...baseContext,
      profile: { ...baseContext.profile, services: [] },
    };
    await expect(executeBuilderSkill(homeServiceHeroSkill, {}, incomplete))
      .rejects.toMatchObject({ code: 'MISSING_PROFILE_FIELDS', missingFields: ['offered_services'] });
  });

  it('rejects a service-area page for an area outside the verified coverage list', async () => {
    await expect(executeBuilderSkill(serviceAreaSkill, { areaName: 'Entebbe' }, baseContext))
      .rejects.toThrow(/not in this workspace profile/);
  });

  it('does not display a missing or unverified guarantee', async () => {
    const result = await executeBuilderSkill(guaranteeSkill, {}, baseContext);
    expect(result.visible).toBe(false);
    expect(result.guaranteeToken).toBeNull();
    expect(result.ownerPrompt).toMatch(/Add the exact guarantee/);
  });

  it('rejects a profile from another workspace', async () => {
    const foreign: SkillContext = {
      ...baseContext,
      profile: { ...baseContext.profile, workspaceId: 'workspace-b' },
    };
    await expect(executeBuilderSkill(homeServiceHeroSkill, {}, foreign))
      .rejects.toMatchObject({ code: 'WORKSPACE_CONTEXT_MISMATCH' });
  });

  it('rejects proof assets from another workspace before a skill can see them', async () => {
    const foreign: SkillContext = {
      ...baseContext,
      proofAssets: [{
        id: 'foreign-review',
        workspaceId: 'workspace-b',
        kind: 'review',
        verified: true,
        source: 'google',
      }],
    };
    await expect(runRegisteredBuilderSkill('skill.section.reviews', {}, foreign))
      .rejects.toMatchObject({ code: 'CROSS_WORKSPACE_PROOF_ASSET' });
  });

  it('uses an acceptance runner that rejects fact-bearing output without profile tokens', async () => {
    const invalidHero = {
      ...homeServiceHeroSkill,
      run: () => ({
        headlineTemplate: 'Emergency plumbing in Kampala',
        subheadlineTemplate: 'Contact the business about the work.',
        primaryCtaLabel: 'Request a quote',
        primaryCtaTarget: 'booking' as const,
      }),
    };
    await expect(executeBuilderSkill(invalidHero, {}, baseContext))
      .rejects.toBeInstanceOf(BuilderSkillAcceptanceError);
  });

  it('keeps owner prompts when optional service-area facts are missing', async () => {
    const context: SkillContext = {
      ...baseContext,
      profile: { ...baseContext.profile, serviceAreas: [] },
    };
    const result = await executeBuilderSkill(serviceFootprintSkill, {}, context);
    expect(result.areaIndexes).toEqual([]);
    expect(result.ownerPrompts).toContain(
      'Add the neighbourhoods and areas the business actually covers.'
    );
  });

  it('resolves skills by an explicit version', () => {
    expect(getBuilderSkill('skill.section.hero.home_service', 1)).toBeDefined();
    expect(getBuilderSkill('skill.section.hero.home_service', 2)).toBeUndefined();
  });

  it('does not bind unsupported or missing profile tokens', () => {
    expect(() => bindBusinessProfileTokens('{inventedClaim}', baseContext.profile))
      .toThrow(/Unsupported business-profile token/);
    expect(() => bindBusinessProfileTokens('{whatsappE164}', baseContext.profile))
      .toThrow(/missing the required value/);
  });
});
