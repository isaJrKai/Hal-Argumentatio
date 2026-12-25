import { describe, expect, it } from 'vitest';
import {
  architectureGateASkill,
  internalLinksSkill,
  navigationSkill,
  runSiteArchitectureGateA,
  sitemapSkill,
} from '../../src/siteBuilder/architectureSkills';
import { executeBuilderSkill } from '../../src/siteBuilder/runtime';
import type { SkillContext } from '../../src/siteBuilder/types';

const context: SkillContext = {
  workspaceId: 'architecture-workspace',
  requestId: 'architecture-1',
  profile: {
    workspaceId: 'architecture-workspace',
    legalName: 'Kampala Drain Services Limited',
    displayName: 'Kampala Drain Services',
    trade: 'plumbing',
    primaryCity: 'Kampala',
    serviceAreas: ['Ntinda', 'Bukoto'],
    services: [
      { id: 'drains', name: 'Drain clearing', slug: 'drain-clearing' },
      { id: 'leaks', name: 'Leak repair', slug: 'leak-repair' },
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
  proofAssets: [],
};

describe('home-service site architecture skills', () => {
  it('creates service and area pages only from explicit profile entries', async () => {
    const sitemap = await executeBuilderSkill(sitemapSkill, {}, context);
    expect(sitemap.pages.map((item) => item.slug)).toEqual(expect.arrayContaining([
      '/',
      'services',
      'services/drain-clearing',
      'services/leak-repair',
      'areas/ntinda',
      'areas/bukoto',
      'about',
      'reviews',
      'contact',
      'legal',
    ]));
    expect(sitemap.pages.find((item) => item.id === 'service:drains')?.primaryKeyword)
      .toBe('Drain clearing Kampala');
    expect(sitemap.pages.find((item) => item.id === 'area:ntinda')?.primaryKeyword)
      .toBe('Drain clearing near Ntinda');
  });

  it('builds a connected graph that passes three-click, orphan and keyword checks', async () => {
    const sitemap = await executeBuilderSkill(sitemapSkill, {}, context);
    const links = await executeBuilderSkill(internalLinksSkill, { sitemap }, context);
    const result = runSiteArchitectureGateA(sitemap, links);
    expect(result.passed).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.reachablePageCount).toBe(sitemap.pages.length);
    expect(result.maximumClickDepth).toBeLessThanOrEqual(3);

    const checked = await executeBuilderSkill(architectureGateASkill, { sitemap, links }, context);
    expect(checked.passed).toBe(true);
  });

  it('flags orphan pages, unknown links and duplicate primary keywords', async () => {
    const sitemap = await executeBuilderSkill(sitemapSkill, {}, context);
    const broken = {
      links: [
        { fromPageId: 'home', toPageIds: ['services-index', 'unknown-page'] },
        { fromPageId: 'services-index', toPageIds: ['service:drains'] },
        { fromPageId: 'service:drains', toPageIds: ['home'] },
      ],
    };
    const duplicateSitemap = {
      ...sitemap,
      pages: sitemap.pages.map((item) => item.id === 'service:leaks'
        ? { ...item, primaryKeyword: 'Drain clearing Kampala' }
        : item),
    };
    const result = runSiteArchitectureGateA(duplicateSitemap, broken);
    expect(result.passed).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(expect.arrayContaining([
      'unknown_page', 'orphan_page', 'unreachable', 'duplicate_primary_keyword',
    ]));
  });

  it('keeps primary navigation below seven and creates breadcrumbs for each page', async () => {
    const sitemap = await executeBuilderSkill(sitemapSkill, {}, context);
    const navigation = await executeBuilderSkill(navigationSkill, { sitemap }, context);
    expect(navigation.header.length).toBeLessThanOrEqual(7);
    expect(navigation.header.map((item) => item.label)).toEqual([
      'Home', 'Services', 'About', 'Reviews', 'Contact',
    ]);
    expect(navigation.breadcrumbs).toHaveLength(sitemap.pages.length);
    expect(navigation.footerColumns.flatMap((column) => column.links).length).toBeGreaterThan(5);
  });
});
