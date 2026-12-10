import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { BuilderProfileContext, BuilderProofAssetContext } from './types';

const safeHref = z.string().min(1).refine(
  (value) =>
    (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) ||
    /^tel:\\+[1-9][0-9]{7,14}$/.test(value),
  'Only internal site paths and E.164 telephone links are allowed.',
);
const shortText = z.string().trim().min(1).max(5000);
const heroSchema = z.object({
  type: z.literal('hero'),
  headline: shortText,
  subheadline: shortText,
  ctaLabel: z.string().trim().min(1).max(60),
  ctaHref: safeHref,
  mediaAssetId: z.string().optional(),
}).strict();
const servicesSchema = z.object({
  type: z.literal('services_grid'),
  heading: shortText,
  items: z.array(z.object({
    sourceServiceId: z.string(),
    title: shortText,
    description: z.string().max(1200).optional(),
    href: safeHref,
  }).strict()).min(1),
}).strict();
const serviceDetailSchema = z.object({
  type: z.literal('service_detail'),
  heading: shortText,
  body: shortText,
  process: z.array(shortText).default([]),
  faqs: z.array(z.object({ question: shortText, answer: shortText }).strict()).default([]),
  ctaLabel: shortText,
  ctaHref: safeHref,
  sourceServiceId: z.string(),
}).strict();
const areaSchema = z.object({
  type: z.literal('service_area'),
  heading: shortText,
  body: shortText,
  areas: z.array(shortText),
  ctaLabel: shortText,
  ctaHref: safeHref,
}).strict();
const trustSchema = z.object({
  type: z.literal('trust_bar'),
  heading: z.string().optional(),
  proofAssetIds: z.array(z.string()),
}).strict();
const reviewsSchema = z.object({
  type: z.literal('reviews'),
  heading: shortText,
  proofAssetIds: z.array(z.string()),
}).strict();
const aboutSchema = z.object({
  type: z.literal('about'),
  heading: shortText,
  body: shortText,
}).strict();
const bookingSchema = z.object({
  type: z.literal('booking'),
  heading: shortText,
  body: z.string().optional(),
  phone: z.string().optional(),
  ctaLabel: shortText,
  ctaHref: safeHref,
}).strict();
const faqSchema = z.object({
  type: z.literal('faq'),
  heading: shortText,
  items: z.array(z.object({ question: shortText, answer: shortText }).strict()).min(1),
}).strict();
const footerSchema = z.object({
  type: z.literal('footer'),
  links: z.array(z.object({ label: shortText, href: safeHref }).strict()).default([]),
}).strict();
const sectionContent = z.discriminatedUnion('type', [
  heroSchema, servicesSchema, serviceDetailSchema, areaSchema, trustSchema,
  reviewsSchema, aboutSchema, bookingSchema, faqSchema, footerSchema,
]);
const sectionSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  state: z.literal('ready'),
  orderIndex: z.number().int().nonnegative(),
  content: sectionContent,
  boundProofAssetIds: z.array(z.string()).default([]),
}).strict();
const mediaSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  altText: z.string().trim().min(10).max(125),
  variants: z.array(z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    byteSize: z.number().int().positive().max(180 * 1024),
    mimeType: z.literal('image/webp'),
    storageKey: z.string().min(1),
  }).strict()).min(1),
}).strict();
const pageSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['home','services_index','service','area','about','reviews','contact','legal']),
  slug: z.string().min(1),
  title: z.string().trim().min(1).max(65),
  metaDescription: z.string().trim().min(1).max(165),
  canonicalPath: z.string().startsWith('/'),
  breadcrumbLabels: z.array(z.string().trim().min(1)),
  sourceServiceId: z.string().optional(),
  sections: z.array(sectionSchema).min(1),
}).strict();
const inputSchema = z.object({
  workspaceId: z.string().min(1),
  siteOrigin: z.string().url().refine((value) => value.startsWith('https://'), 'Site origin must use HTTPS.'),
  profile: z.custom<BuilderProfileContext>(),
  proofAssets: z.array(z.custom<BuilderProofAssetContext>()),
  mediaAssets: z.array(mediaSchema),
  pages: z.array(pageSchema).min(1),
  truthCheckPassed: z.literal(true),
  qualityReport: z.object({
    allPassed: z.literal(true),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict(),
}).strict();

type Input = z.output<typeof inputSchema>;
type Page = z.output<typeof pageSchema>;
type Section = z.output<typeof sectionSchema>;
export interface RenderedSitePage {
  pageId: string;
  path: string;
  canonicalUrl: string;
  html: string;
  jsonLd: Record<string, unknown>[];
}
export interface RenderedSite {
  workspaceId: string;
  siteOrigin: string;
  pages: RenderedSitePage[];
  css: string;
  contentHash: string;
}

export const SITE_BUILDER_CSS = `
:root{color-scheme:light;--ink:#1a1a1a;--paper:#f6f1e4;--brand:#0b2e24;--accent:#e9b824;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ink);background:var(--paper)}
*{box-sizing:border-box}body{margin:0;line-height:1.55}a{color:var(--brand);text-underline-offset:.2em}a:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
main,header,footer{width:min(100% - 2rem,72rem);margin-inline:auto}header,footer{padding:1.25rem 0}main{padding-block:1rem 3rem}
h1{font-size:clamp(2rem,6vw,3.5rem);line-height:1.08;max-width:18ch}h2{line-height:1.2}section{padding-block:1.5rem;border-bottom:1px solid #d8d1c1}
.cta{display:inline-flex;align-items:center;min-height:44px;padding:.7rem 1rem;background:var(--brand);color:white;border-radius:.35rem;text-decoration:none;font-weight:650}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:1rem}figure{margin:0}img{display:block;max-width:100%;height:auto}
blockquote{margin:0;padding:1rem;border-left:3px solid var(--accent)}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]!);
}
function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
function absoluteUrl(origin: string, path: string): string {
  return new URL(path, `${origin.replace(/\\/$/, '')}/`).toString();
}
function safeMediaUrl(storageKey: string, workspaceId: string): string {
  const normalized = storageKey.replace(/\\/g, '/');
  const parts = normalized.split('/');
  if (
    parts.some((part) => part === '..' || part === '.') ||
    parts[0] !== 'media' ||
    parts[1] !== workspaceId
  ) {
    throw new Error('Media storage key is not tenant-scoped or contains a traversal segment.');
  }
  return `/media/${parts.map((part) => encodeURIComponent(part)).join('/')}`;
}
function verifiedProof(id: string, input: Input): BuilderProofAssetContext {
  const asset = input.proofAssets.find((item) =>
    item.id === id && item.workspaceId === input.workspaceId && item.verified
  );
  if (!asset) throw new Error(`Proof asset ${id} is missing, unverified or belongs to another workspace.`);
  return asset;
}
function renderMedia(id: string, input: Input): string {
  const asset = input.mediaAssets.find((item) =>
    item.id === id && item.workspaceId === input.workspaceId
  );
  if (!asset) throw new Error(`Media asset ${id} is missing or belongs to another workspace.`);
  const variants = [...asset.variants].sort((a, b) => a.width - b.width);
  if (variants.some((item) => item.byteSize > 180 * 1024 || item.mimeType !== 'image/webp')) {
    throw new Error('Media asset violates the image format or 180 KB budget.');
  }
  for (const variant of variants) safeMediaUrl(variant.storageKey, input.workspaceId);
  const largest = variants[variants.length - 1];
  const srcset = variants.map((variant) =>
    `${escapeHtml(safeMediaUrl(variant.storageKey, input.workspaceId))} ${variant.width}w`
  ).join(', ');
  return `<img src="${escapeHtml(safeMediaUrl(largest.storageKey, input.workspaceId))}" srcset="${srcset}" sizes="(max-width: 640px) 100vw, 1280px" width="${largest.width}" height="${largest.height}" loading="eager" decoding="async" alt="${escapeHtml(asset.altText)}">`;
}
function pageJsonLd(page: Page, input: Input): Record<string, unknown>[] {
  const origin = input.siteOrigin.replace(/\\/$/, '');
  const canonical = absoluteUrl(origin, page.canonicalPath);
  const output: Record<string, unknown>[] = [];
  if (page.type === 'home') {
    const local: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: input.profile.displayName,
      url: canonical,
      areaServed: [input.profile.primaryCity, ...input.profile.serviceAreas],
    };
    if (input.profile.phoneE164) local.telephone = input.profile.phoneE164;
    const googleProof = input.proofAssets.find((asset) =>
      asset.workspaceId === input.workspaceId &&
      asset.verified &&
      asset.kind === 'review' &&
      asset.source === 'google' &&
      asset.value?.googleRating === input.profile.googleRating &&
      asset.value?.googleReviewCount === input.profile.googleReviewCount
    );
    if (googleProof && input.profile.googleRating !== null && input.profile.googleReviewCount !== null) {
      local.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: input.profile.googleRating,
        reviewCount: input.profile.googleReviewCount,
      };
    }
    output.push(local);
  }
  if (page.type === 'service') {
    const service = input.profile.services.find((item) => item.id === page.sourceServiceId);
    if (!service) throw new Error('Service page does not map to a profile-listed service.');
    output.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: service.name,
      provider: { '@type': 'LocalBusiness', name: input.profile.displayName },
      areaServed: [input.profile.primaryCity, ...input.profile.serviceAreas],
      url: canonical,
    });
  }
  const faqItems = page.sections.flatMap((section) =>
    section.content.type === 'faq'
      ? section.content.items
      : section.content.type === 'service_detail'
        ? section.content.faqs
        : []
  );
  if (faqItems.length > 0) {
    output.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    });
  }
  output.push({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: page.breadcrumbLabels.map((label, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: label,
    })),
  });
  return output;
}
function renderSection(section: Section, input: Input): string {
  const content = section.content;
  switch (content.type) {
    case 'hero':
      return `<section class="hero"><h1>${escapeHtml(content.headline)}</h1><p>${escapeHtml(content.subheadline)}</p>${content.mediaAssetId ? renderMedia(content.mediaAssetId, input) : ''}<p><a class="cta" href="${escapeHtml(content.ctaHref)}">${escapeHtml(content.ctaLabel)}</a></p></section>`;
    case 'services_grid':
      return `<section><h2>${escapeHtml(content.heading)}</h2><div class="cards">${content.items.map((item) => `<article><h3><a href="${escapeHtml(item.href)}">${escapeHtml(item.title)}</a></h3>${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}</article>`).join('')}</div></section>`;
    case 'service_detail':
      return `<section><h2>${escapeHtml(content.heading)}</h2><p>${escapeHtml(content.body)}</p>${content.process.length ? `<ol>${content.process.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ol>` : ''}<p><a class="cta" href="${escapeHtml(content.ctaHref)}">${escapeHtml(content.ctaLabel)}</a></p></section>`;
    case 'service_area':
      return `<section><h2>${escapeHtml(content.heading)}</h2><p>${escapeHtml(content.body)}</p><ul>${content.areas.map((area) => `<li>${escapeHtml(area)}</li>`).join('')}</ul><p><a class="cta" href="${escapeHtml(content.ctaHref)}">${escapeHtml(content.ctaLabel)}</a></p></section>`;
    case 'trust_bar': {
      const proofs = content.proofAssetIds.map((id) => verifiedProof(id, input));
      return `<section class="trust">${content.heading ? `<h2>${escapeHtml(content.heading)}</h2>` : ''}<ul>${proofs.map((asset) => `<li>${escapeHtml(asset.statement || asset.kind)}</li>`).join('')}</ul></section>`;
    }
    case 'reviews': {
      const proofs = content.proofAssetIds.map((id) => verifiedProof(id, input));
      if (proofs.some((asset) => asset.kind !== 'review' || !asset.statement)) {
        throw new Error('Only verified review proof assets with real text may appear in testimonials.');
      }
      return `<section><h2>${escapeHtml(content.heading)}</h2>${proofs.map((asset) => `<blockquote>${escapeHtml(asset.statement || '')}</blockquote>`).join('')}</section>`;
    }
    case 'about':
      return `<section><h2>${escapeHtml(content.heading)}</h2><p>${escapeHtml(content.body)}</p></section>`;
    case 'booking':
      return `<section><h2>${escapeHtml(content.heading)}</h2>${content.body ? `<p>${escapeHtml(content.body)}</p>` : ''}${content.phone ? `<p><a href="tel:${escapeHtml(content.phone)}">Call ${escapeHtml(content.phone)}</a></p>` : ''}<p><a class="cta" href="${escapeHtml(content.ctaHref)}">${escapeHtml(content.ctaLabel)}</a></p></section>`;
    case 'faq':
      return `<section><h2>${escapeHtml(content.heading)}</h2>${content.items.map((item) => `<details><summary>${escapeHtml(item.question)}</summary><p>${escapeHtml(item.answer)}</p></details>`).join('')}</section>`;
    case 'footer':
      return `<section><nav aria-label="Footer"><ul>${content.links.map((item) => `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`).join('')}</ul></nav></section>`;
  }
}
function renderPage(page: Page, input: Input): RenderedSitePage {
  const sections = [...page.sections].sort((a, b) => a.orderIndex - b.orderIndex);
  if (sections[0]?.content.type !== 'hero') throw new Error(`Page ${page.id} must start with a hero/CTA section.`);
  if (sections.filter((section) => section.content.type === 'hero').length !== 1) {
    throw new Error('Each page must contain exactly one H1/hero section.');
  }
  for (const section of sections) {
    if (section.workspaceId !== input.workspaceId || section.state !== 'ready') {
      throw new Error('All sections must belong to the workspace and be ready before rendering.');
    }
    for (const proofId of section.boundProofAssetIds) verifiedProof(proofId, input);
  }
  const jsonLd = pageJsonLd(page, input);
  const content = sections.map((section) => renderSection(section, input)).join('\n');
  const scripts = jsonLd.map((item) => `<script type="application/ld+json">${safeJson(item)}</script>`).join('\n');
  const canonical = absoluteUrl(input.siteOrigin, page.canonicalPath);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(page.title)}</title><meta name="description" content="${escapeHtml(page.metaDescription)}"><link rel="canonical" href="${escapeHtml(canonical)}">${scripts}</head><body><header><a href="/">${escapeHtml(input.profile.displayName)}</a></header><main>${content}</main><footer><p>${escapeHtml(input.profile.displayName)}</p>${input.profile.phoneE164 ? `<a href="tel:${escapeHtml(input.profile.phoneE164)}">${escapeHtml(input.profile.phoneE164)}</a>` : ''}</footer></body></html>`;
  return { pageId: page.id, path: page.canonicalPath, canonicalUrl: canonical, html, jsonLd };
}
function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}
export function renderHomeServiceSite(raw: unknown): RenderedSite {
  const input = inputSchema.parse(raw);
  if (input.profile.workspaceId !== input.workspaceId) throw new Error('Profile workspace mismatch.');
  if (!input.truthCheckPassed || !input.qualityReport.allPassed) throw new Error('Truth and quality gates must pass before rendering.');
  const origin = new URL(input.siteOrigin);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('Site origin must be a clean HTTPS origin with no path, query or credentials.');
  }
  const paths = new Set<string>();
  for (const page of input.pages) {
    if (page.canonicalPath !== (page.slug === '/' ? '/' : `/${page.slug}`)) throw new Error('Canonical path does not match clean slug.');
    if (paths.has(page.canonicalPath)) throw new Error('Duplicate canonical page path.');
    paths.add(page.canonicalPath);
  }
  const pages = input.pages.map((page) => renderPage(page, input));
  const material = pages.map((page) => page.html).join('\n');
  const contentHash = createHash('sha256').update(material).digest('hex');
  return {
    workspaceId: input.workspaceId,
    siteOrigin: origin.origin,
    pages,
    css: SITE_BUILDER_CSS,
    contentHash,
  };
}
