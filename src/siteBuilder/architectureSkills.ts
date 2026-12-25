import { z } from 'zod';
import type { BuilderSkill, SkillContext } from './types';

const pageType = z.enum([
  'home', 'services_index', 'service', 'area', 'about', 'reviews', 'contact', 'legal',
]);

const sitemapPageSchema = z.object({
  id: z.string().min(1),
  type: pageType,
  slug: z.string().min(1),
  canonicalPath: z.string().startsWith('/'),
  title: z.string().min(1),
  primaryKeyword: z.string().nullable(),
  sortOrder: z.number().int().nonnegative(),
}).strict();

const sitemapSchema = z.object({
  rootPageId: z.string().min(1),
  pages: z.array(sitemapPageSchema).min(6).max(500),
}).strict();

export type SiteSitemap = z.output<typeof sitemapSchema>;
export type SiteSitemapPage = z.output<typeof sitemapPageSchema>;

function slugify(value: string): string {
  return value.toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function page(
  id: string,
  type: z.output<typeof pageType>,
  slug: string,
  title: string,
  primaryKeyword: string | null,
  sortOrder: number
): SiteSitemapPage {
  return {
    id,
    type,
    slug,
    canonicalPath: slug === '/' ? '/' : `/${slug}`,
    title,
    primaryKeyword,
    sortOrder,
  };
}

const sitemapInput = z.object({}).strict();

export const sitemapSkill: BuilderSkill<typeof sitemapInput, typeof sitemapSchema> = {
  id: 'skill.arch.sitemap',
  version: 1,
  purpose: 'Create the site page tree from actual profile services and contractor-confirmed service areas.',
  inputSchema: sitemapInput,
  outputSchema: sitemapSchema,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: ['primary_city', 'offered_services'],
  acceptance: [{
    id: 'sitemap-has-unique-slugs-and-keywords',
    description: 'Every page has a unique route and a primary keyword is assigned to at most one page.',
    check: (output) => {
      const slugs = output.pages.map((item) => item.slug.toLowerCase());
      const keywords = output.pages.flatMap((item) =>
        item.primaryKeyword ? [item.primaryKeyword.trim().toLowerCase().replace(/\s+/g, ' ')] : []
      );
      return {
        passed: new Set(slugs).size === slugs.length &&
          new Set(keywords).size === keywords.length &&
          output.pages.some((item) => item.id === output.rootPageId && item.type === 'home'),
        reason: 'Sitemap routes or primary keywords are duplicated, or the home page is missing.',
      };
    },
  }],
  run: (_input, context) => {
    const services = context.profile.services;
    const primaryService = services[0];
    if (!primaryService) throw new Error('At least one contractor-supplied service is required to build a local site architecture.');

    const pages: SiteSitemapPage[] = [
      page('home', 'home', '/', 'Home', `home service company ${context.profile.primaryCity}`, 0),
      page('services-index', 'services_index', 'services', 'Services', `home services in ${context.profile.primaryCity}`, 1),
    ];

    for (const [index, service] of services.entries()) {
      const slug = slugify(service.slug || service.name);
      if (!slug) throw new Error(`Service "${service.id}" cannot produce a safe URL slug.`);
      pages.push(page(
        `service:${service.id}`,
        'service',
        `services/${slug}`,
        service.name,
        `${service.name} ${context.profile.primaryCity}`,
        2 + index
      ));
    }

    const seenAreas = new Set<string>();
    for (const [index, area] of context.profile.serviceAreas.entries()) {
      const key = area.trim().toLocaleLowerCase();
      const slug = slugify(area);
      if (!slug || seenAreas.has(key)) continue;
      seenAreas.add(key);
      pages.push(page(
        `area:${slug}`,
        'area',
        `areas/${slug}`,
        `Services in ${area.trim()}`,
        `${primaryService.name} near ${area.trim()}`,
        100 + index
      ));
    }

    pages.push(
      page('about', 'about', 'about', 'About', null, 900),
      page('reviews', 'reviews', 'reviews', 'Reviews', null, 901),
      page('contact', 'contact', 'contact', 'Contact and booking', null, 902),
      page('legal', 'legal', 'legal', 'Legal information', null, 903),
    );
    return { rootPageId: 'home', pages };
  },
};

const linkInput = z.object({ sitemap: sitemapSchema }).strict();
const linkOutput = z.object({
  links: z.array(z.object({
    fromPageId: z.string().min(1),
    toPageIds: z.array(z.string()),
  }).strict()),
}).strict();

export const internalLinksSkill: BuilderSkill<typeof linkInput, typeof linkOutput> = {
  id: 'skill.arch.internal_links',
  version: 1,
  purpose: 'Create a connected internal link graph from the generated sitemap.',
  inputSchema: linkInput,
  outputSchema: linkOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'internal-links-target-known-pages',
    description: 'Every source and destination link must refer to a page in the sitemap.',
    check: (output, context) => {
      const sitemap = (context as SkillContext & { sitemap?: SiteSitemap }).sitemap;
      const known = sitemap ? new Set(sitemap.pages.map((item) => item.id)) : null;
      // The graph itself is also checked by the explicit Gate A runner below.
      return {
        passed: output.links.every((item) =>
          item.fromPageId.length > 0 && item.toPageIds.every((id) => id.length > 0)
        ) && (known === null || output.links.every((item) =>
          known.has(item.fromPageId) && item.toPageIds.every((id) => known.has(id))
        )),
        reason: 'Internal links contain an unknown page reference.',
      };
    },
  }],
  run: (input) => {
    const pages = input.sitemap.pages;
    const ids = new Set(pages.map((item) => item.id));
    const home = input.sitemap.rootPageId;
    const servicesIndex = pages.find((item) => item.type === 'services_index')?.id;
    const contact = pages.find((item) => item.type === 'contact')?.id;
    const about = pages.find((item) => item.type === 'about')?.id;
    const reviews = pages.find((item) => item.type === 'reviews')?.id;
    const legal = pages.find((item) => item.type === 'legal')?.id;
    const serviceIds = pages.filter((item) => item.type === 'service').map((item) => item.id);
    const areaIds = pages.filter((item) => item.type === 'area').map((item) => item.id);
    const pick = (...values: Array<string | undefined>) =>
      [...new Set(values.filter((value): value is string => Boolean(value) && ids.has(value)))];

    const links = pages.map((item) => {
      let toPageIds: string[] = [];
      if (item.id === home) {
        toPageIds = pick(servicesIndex, about, reviews, contact);
      } else if (item.type === 'services_index') {
        toPageIds = pick(...serviceIds, ...areaIds, contact, about);
      } else if (item.type === 'service') {
        toPageIds = pick(servicesIndex, ...areaIds.slice(0, 12), reviews, contact);
      } else if (item.type === 'area') {
        toPageIds = pick(servicesIndex, ...serviceIds.slice(0, 12), reviews, contact);
      } else if (item.type === 'about') {
        toPageIds = pick(servicesIndex, reviews, contact);
      } else if (item.type === 'reviews') {
        toPageIds = pick(servicesIndex, about, contact);
      } else if (item.type === 'contact') {
        toPageIds = pick(servicesIndex, about, legal);
      } else if (item.type === 'legal') {
        toPageIds = pick(home, contact);
      }
      return { fromPageId: item.id, toPageIds };
    });
    return { links };
  },
};

const navInput = z.object({ sitemap: sitemapSchema }).strict();
const navLink = z.object({
  label: z.string().min(1),
  pageId: z.string().min(1),
  href: z.string().startsWith('/'),
}).strict();
const navigationOutputSchema = z.object({
  header: z.array(navLink).max(7),
  footerColumns: z.array(z.object({
    title: z.string().min(1),
    links: z.array(navLink),
  }).strict()),
  breadcrumbs: z.array(z.object({
    pageId: z.string(),
    ancestors: z.array(z.string()),
  }).strict()),
}).strict();

export const navigationSkill: BuilderSkill<typeof navInput, typeof navigationOutputSchema> = {
  id: 'skill.arch.navigation',
  version: 1,
  purpose: 'Create a small header navigation, useful footer links and breadcrumbs for each site page.',
  inputSchema: navInput,
  outputSchema: navigationOutputSchema,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'navigation-has-known-targets-and-small-header',
    description: 'Header has no more than seven links and every navigation target exists.',
    check: (output, context) => {
      const pages = (context as SkillContext & { sitemap?: SiteSitemap }).sitemap?.pages;
      const known = pages ? new Set(pages.map((item) => item.id)) : null;
      const links = [
        ...output.header,
        ...output.footerColumns.flatMap((column) => column.links),
      ];
      return {
        passed: output.header.length <= 7 &&
          (known === null || links.every((link) => known.has(link.pageId))) &&
          output.breadcrumbs.every((crumb) => !known || known.has(crumb.pageId)),
        reason: 'Navigation exceeds the header limit or references a missing page.',
      };
    },
  }],
  run: (input) => {
    const pages = input.sitemap.pages;
    const byType = (type: SiteSitemapPage['type']) => pages.find((item) => item.type === type);
    const link = (item: SiteSitemapPage | undefined, label: string): z.output<typeof navLink> | null =>
      item ? { label, pageId: item.id, href: item.canonicalPath } : null;
    const compact = (items: Array<z.output<typeof navLink> | null>) =>
      items.filter((item): item is z.output<typeof navLink> => item !== null);

    const header = compact([
      link(byType('home'), 'Home'),
      link(byType('services_index'), 'Services'),
      link(byType('about'), 'About'),
      link(byType('reviews'), 'Reviews'),
      link(byType('contact'), 'Contact'),
    ]);
    const servicePages = pages.filter((item) => item.type === 'service');
    const areaPages = pages.filter((item) => item.type === 'area');
    const footerColumns = [
      {
        title: 'Company',
        links: compact([link(byType('about'), 'About'), link(byType('reviews'), 'Reviews')]),
      },
      {
        title: 'Services',
        links: compact([
          link(byType('services_index'), 'All services'),
          ...servicePages.map((item) => link(item, item.title)),
        ]),
      },
      {
        title: 'Areas',
        links: areaPages.map((item) => ({
          label: item.title,
          pageId: item.id,
          href: item.canonicalPath,
        })),
      },
      {
        title: 'Contact',
        links: compact([link(byType('contact'), 'Contact and booking'), link(byType('legal'), 'Legal information')]),
      },
    ];
    const homeId = byType('home')?.id;
    const servicesId = byType('services_index')?.id;
    const breadcrumbs = pages.map((item) => {
      if (item.id === homeId) return { pageId: item.id, ancestors: [] };
      if (item.type === 'service') return { pageId: item.id, ancestors: [homeId, servicesId].filter((id): id is string => Boolean(id)) };
      if (item.type === 'services_index' || item.type === 'area') {
        return { pageId: item.id, ancestors: homeId ? [homeId] : [] };
      }
      const ancestors = [homeId].filter((id): id is string => Boolean(id));
      return { pageId: item.id, ancestors };
    });
    return { header, footerColumns, breadcrumbs };
  },
};

export interface ArchitectureGateIssue {
  code: 'unknown_page' | 'orphan_page' | 'no_outbound_link' | 'unreachable' | 'over_three_clicks' | 'duplicate_primary_keyword' | 'missing_root';
  pageId?: string;
  detail: string;
}

export interface ArchitectureGateResult {
  passed: boolean;
  issues: ArchitectureGateIssue[];
  pageCount: number;
  reachablePageCount: number;
  maximumClickDepth: number;
}

export function runSiteArchitectureGateA(
  sitemap: SiteSitemap,
  links: z.output<typeof linkOutput>
): ArchitectureGateResult {
  const issues: ArchitectureGateIssue[] = [];
  const pageIds = new Set(sitemap.pages.map((item) => item.id));
  const pageById = new Map(sitemap.pages.map((item) => [item.id, item]));
  if (!pageById.has(sitemap.rootPageId) || pageById.get(sitemap.rootPageId)?.type !== 'home') {
    issues.push({ code: 'missing_root', detail: 'The sitemap root must identify the home page.' });
  }

  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, number>();
  for (const page of sitemap.pages) {
    outgoing.set(page.id, []);
    incoming.set(page.id, 0);
  }
  for (const link of links.links) {
    if (!pageIds.has(link.fromPageId)) {
      issues.push({ code: 'unknown_page', pageId: link.fromPageId, detail: 'A link source is not in the sitemap.' });
      continue;
    }
    for (const target of link.toPageIds) {
      if (!pageIds.has(target)) {
        issues.push({ code: 'unknown_page', pageId: link.fromPageId, detail: `Link target "${target}" is not in the sitemap.` });
        continue;
      }
      outgoing.get(link.fromPageId)?.push(target);
      incoming.set(target, (incoming.get(target) || 0) + 1);
    }
  }

  const keywordOwners = new Map<string, string>();
  for (const page of sitemap.pages) {
    if (page.id !== sitemap.rootPageId && (incoming.get(page.id) || 0) === 0) {
      issues.push({ code: 'orphan_page', pageId: page.id, detail: 'Page has no inbound internal link.' });
    }
    if ((outgoing.get(page.id) || []).length === 0) {
      issues.push({ code: 'no_outbound_link', pageId: page.id, detail: 'Page has no outbound internal link.' });
    }
    if (page.primaryKeyword) {
      const key = page.primaryKeyword.trim().toLowerCase().replace(/\s+/g, ' ');
      const existing = keywordOwners.get(key);
      if (existing) {
        issues.push({
          code: 'duplicate_primary_keyword',
          pageId: page.id,
          detail: `Primary keyword duplicates page "${existing}".`,
        });
      } else {
        keywordOwners.set(key, page.id);
      }
    }
  }

  const distance = new Map<string, number>();
  const queue: string[] = [sitemap.rootPageId];
  if (pageIds.has(sitemap.rootPageId)) distance.set(sitemap.rootPageId, 0);
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    const depth = distance.get(current);
    if (depth === undefined) continue;
    for (const target of outgoing.get(current) || []) {
      if (!distance.has(target)) {
        distance.set(target, depth + 1);
        queue.push(target);
      }
    }
  }
  let maximumClickDepth = 0;
  for (const page of sitemap.pages) {
    const depth = distance.get(page.id);
    if (depth === undefined) {
      issues.push({ code: 'unreachable', pageId: page.id, detail: 'Page cannot be reached from Home.' });
    } else {
      maximumClickDepth = Math.max(maximumClickDepth, depth);
      if (depth > 3) {
        issues.push({
          code: 'over_three_clicks',
          pageId: page.id,
          detail: `Page requires ${depth} clicks from Home; maximum is three.`,
        });
      }
    }
  }

  return {
    passed: issues.length === 0,
    issues,
    pageCount: sitemap.pages.length,
    reachablePageCount: distance.size,
    maximumClickDepth,
  };
}

const gateInput = z.object({
  sitemap: sitemapSchema,
  links: linkOutput,
}).strict();

const gateOutput = z.object({
  passed: z.boolean(),
  issues: z.array(z.object({
    code: z.enum([
      'unknown_page', 'orphan_page', 'no_outbound_link', 'unreachable',
      'over_three_clicks', 'duplicate_primary_keyword', 'missing_root',
    ]),
    pageId: z.string().optional(),
    detail: z.string(),
  }).strict()),
  pageCount: z.number().int().nonnegative(),
  reachablePageCount: z.number().int().nonnegative(),
  maximumClickDepth: z.number().int().nonnegative(),
}).strict();

export const architectureGateASkill: BuilderSkill<typeof gateInput, typeof gateOutput> = {
  id: 'skill.quality.architecture_gate_a',
  version: 1,
  purpose: 'Enforce three-click reachability, no orphans and one page per primary keyword.',
  inputSchema: gateInput,
  outputSchema: gateOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'architecture-gate-passes',
    description: 'All sitemap and internal-link architecture invariants pass.',
    check: (output) => ({
      passed: output.passed && output.issues.length === 0,
      reason: 'Site architecture must pass Gate A before the draft can proceed.',
    }),
  }],
  run: (input) => runSiteArchitectureGateA(input.sitemap, input.links),
};
