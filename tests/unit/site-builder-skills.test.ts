import { describe, expect, it } from 'vitest';
import { buildHomeServiceSectionDraft } from '../../src/siteBuilder/pipeline';
import { bindBusinessProfileTokens } from '../../src/siteBuilder/bindings';
import { executeBuilderSkill } from '../../src/siteBuilder/runtime';
import { getAllBuilderSkills, runRegisteredBuilderSkill } from '../../src/siteBuilder/registry';
import { homeServiceHeroSkill } from '../../src/siteBuilder/sectionSkills';
import type { SkillContext } from '../../src/siteBuilder/types';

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
    yearsInBusiness: null,
    licenceNumber: null,
    insured: null,
    googleRating: null,
    googleReviewCount: null,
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
      id: 'photo-verified',
      workspaceId: 'workspace-a',
      kind: 'photo',
      verified: true,
      source: 'contractor_upload',
    },
    {
      id: 'review-verified',
      workspaceId: 'workspace-a',
      kind: 'review',
      statement: 'A customer review with verified source evidence.',
      verified: true,
      source: 'google',
    },
  ],
};

describe('home-service builder skill contracts', () => {
  it('registers versioned section skills with factual claims disabled', () => {
    const skills = getAllBuilderSkills();
    expect(skills.map((skill) => skill.id)).toEqual(expect.arrayContaining([
      'skill.section.hero.home_service',
      'skill.section.services_grid',
      'skill.section.trust_bar',
      'skill.section.reviews',
      'skill.section.about',
    ]));
    expect(skills.every((skill) => skill.mayStateFacts === false)).toBe(true);
  });

  it('keeps profile facts as tokens until the explicit binding stage', async () => {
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

  it('builds section drafts from the profile and verified evidence only', async () => {
    const draft = await buildHomeServiceSectionDraft(baseContext);

    expect(draft.hero.headline).toBe('Blocked drain clearing in Kampala');
    expect(draft.services.items).toHaveLength(2);
    expect(draft.services.items[0]).toMatchObject({
      sourceServiceId: 'service-drains',
      title: 'Blocked drain clearing',
      href: '/services/blocked-drain-clearing',
    });
    expect(draft.trust.visibleAssetIds).toEqual([]);
    expect(draft.reviews.visibleAssetIds).toEqual(['review-verified']);
    expect(draft.reviews.ownerPrompts).toEqual([]);
    expect(draft.about.body).toContain('Kampala Drain Services');
  });

  it('rejects missing required profile facts instead of guessing', async () => {
    const incomplete: SkillContext = {
      ...baseContext,
      profile: { ...baseContext.profile, services: [] },
    };
    await expect(executeBuilderSkill(homeServiceHeroSkill, {}, incomplete))
      .rejects.toMatchObject({ code: 'MISSING_PROFILE_FIELDS' });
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

  it('does not bind unsupported or missing profile tokens', () => {
    expect(() => bindBusinessProfileTokens('{inventedClaim}', baseContext.profile))
      .toThrow(/Unsupported business-profile token/);
    expect(() => bindBusinessProfileTokens('{whatsappE164}', baseContext.profile))
      .toThrow(/missing the required value/);
  });
});
