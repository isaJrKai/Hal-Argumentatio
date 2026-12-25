import { describe, expect, it } from 'vitest';
import { renderHomeServiceSite } from '../../src/siteBuilder/renderer';

const base = {
  workspaceId: 'render-workspace',
  siteOrigin: 'https://example.test',
  profile: {
    workspaceId: 'render-workspace',
    legalName: 'Kampala Drain Services Limited',
    displayName: 'Kampala Drain Services',
    trade: 'plumbing',
    primaryCity: 'Kampala',
    serviceAreas: ['Ntinda'],
    services: [{ id: 'drains', name: 'Drain clearing', slug: 'drain-clearing' }],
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
  mediaAssets: [],
  pages: [{
    id: 'home',
    type: 'home',
    slug: '/',
    title: 'Kampala Drain Services and Local Plumbing Help',
    metaDescription: 'Kampala Drain Services provides information about drain clearing in Kampala and how to request help for your home.',
    canonicalPath: '/',
    breadcrumbLabels: ['Home'],
    sections: [{
      id: 'hero',
      workspaceId: 'render-workspace',
      state: 'ready',
      orderIndex: 0,
      boundProofAssetIds: [],
      content: {
        type: 'hero',
        headline: 'Drain clearing in Kampala',
        subheadline: 'Ask about our drain clearing service.',
        ctaLabel: 'Request a quote',
        ctaHref: '/contact',
      },
    }],
  }],
  truthCheckPassed: true,
  qualityReport: { allPassed: true, contentHash: 'a'.repeat(64) },
};

describe('deterministic home-service renderer', () => {
  it('renders static semantic HTML, a CTA, absolute canonical and profile-derived LocalBusiness JSON-LD', () => {
    const site = renderHomeServiceSite(base);
    const page = site.pages[0];
    expect(page.html).toContain('<!doctype html>');
    expect(page.html).toContain('<h1>Drain clearing in Kampala</h1>');
    expect(page.html).toContain('class="cta" href="/contact"');
    expect(page.canonicalUrl).toBe('https://example.test/');
    expect(page.html).toContain('https://example.test/');
    expect(page.html).toContain('type="application/ld+json"');
    expect(page.jsonLd.some((item) => item['@type'] === 'LocalBusiness')).toBe(true);
    expect(page.html).not.toContain('<script src=');
  });

  it('escapes untrusted copy and rejects raw HTML injection', () => {
    const unsafe = {
      ...base,
      pages: [{
        ...base.pages[0],
        sections: [{
          ...base.pages[0].sections[0],
          content: { ...base.pages[0].sections[0].content, headline: '<img src=x onerror=alert(1)>' },
        }],
      }],
    };
    const html = renderHomeServiceSite(unsafe).pages[0].html;
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img src=x');
  });

  it('refuses rendering unless both truth and quality gates pass', () => {
    expect(() => renderHomeServiceSite({ ...base, truthCheckPassed: false })).toThrow();
    expect(() => renderHomeServiceSite({ ...base, qualityReport: { ...base.qualityReport, allPassed: false } })).toThrow();
  });

  it('rejects sections from another workspace or still needing owner input', () => {
    const foreign = {
      ...base,
      pages: [{
        ...base.pages[0],
        sections: [{ ...base.pages[0].sections[0], workspaceId: 'other-workspace' }],
      }],
    };
    expect(() => renderHomeServiceSite(foreign)).toThrow(/workspace and be ready/);
    const pending = {
      ...base,
      pages: [{
        ...base.pages[0],
        sections: [{ ...base.pages[0].sections[0], state: 'needs_input' }],
      }],
    };
    expect(() => renderHomeServiceSite(pending)).toThrow(/workspace and be ready/);
  });

  it('omits aggregate rating unless matching verified Google proof exists', () => {
    const withRating = { ...base, profile: { ...base.profile, googleRating: 4.8, googleReviewCount: 120 } };
    expect(renderHomeServiceSite(withRating).pages[0].jsonLd[0].aggregateRating).toBeUndefined();
    const backed = {
      ...withRating,
      proofAssets: [{
        id: 'google-proof',
        workspaceId: 'render-workspace',
        kind: 'review',
        statement: 'Google review source checked',
        valueJson: { googleRating: 4.8, googleReviewCount: 120 },
        verified: true,
        source: 'google',
      }],
    };
    expect(renderHomeServiceSite(backed).pages[0].jsonLd[0].aggregateRating).toMatchObject({ ratingValue: 4.8, reviewCount: 120 });
  });

  it('rejects media that is not tenant-owned, WebP, width-correct or within budget', () => {
    const invalid = {
      ...base,
      mediaAssets: [{
        id: 'hero',
        workspaceId: 'other-workspace',
        altText: 'A plumber clearing a residential drain.',
        variants: [{
          width: 1200, height: 800, byteSize: 1000, mimeType: 'image/webp',
          storageKey: 'media/other-workspace/hero.webp',
        }],
      }],
      pages: [{
        ...base.pages[0],
        sections: [{
          ...base.pages[0].sections[0],
          content: { ...base.pages[0].sections[0].content, mediaAssetId: 'hero' },
        }],
      }],
    };
    expect(() => renderHomeServiceSite(invalid)).toThrow(/Media asset/);
  });

  it('requires an absolute HTTPS origin and emits origin-based canonicals', () => {
    expect(() => renderHomeServiceSite({ ...base, siteOrigin: 'http://example.test' })).toThrow();
    expect(() => renderHomeServiceSite({ ...base, siteOrigin: 'https://example.test/unsafe/path' })).toThrow();
  });
});
