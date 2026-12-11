import { describe, expect, it } from 'vitest';
import { analyzeWebsiteHtml, auditPublicWebsite } from '../../src/services/websiteAudit';

describe('website technical SEO inspection', () => {
  it('measures common homepage metadata and mobile signals', () => {
    const html = `<!doctype html><html lang="en"><head>
      <title>Local Plumbing | City</title>
      <meta name="description" content="Emergency plumbing and heating services.">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <link rel="canonical" href="https://example.org/">
      <script type="application/ld+json">{"@type":"LocalBusiness"}</script>
    </head><body><h1>Plumbing services</h1><img src="/team.jpg" alt="Our team">
      <a href="/services">Services</a><a href="https://supplier.test">Supplier</a>
    </body></html>`;
    const result = analyzeWebsiteHtml(html, 'https://example.org/');
    expect(result.title).toBe('Local Plumbing | City');
    expect(result.metaDescription).toContain('Emergency plumbing');
    expect(result.h1Count).toBe(1);
    expect(result.viewportConfigured).toBe(true);
    expect(result.hasStructuredData).toBe(true);
    expect(result.internalLinkCount).toBe(1);
    expect(result.externalLinkCount).toBe(1);
    expect(result.technicalSeoScore).toBe(100);
    expect(result.issues).toEqual([]);
  });

  it('rejects IP-literal targets before making an outbound request', async () => {
    await expect(auditPublicWebsite('http://127.0.0.1')).rejects.toThrow(/public HTTP\/HTTPS domain names/i);
  });

  it('reports missing and harmful indexability signals without inventing traffic metrics', () => {
    const html = `<html><head><meta name="robots" content="noindex"></head><body>
      <h1>One</h1><h1>Two</h1><img src="/hero.jpg"><a href="/contact">Contact</a>
    </body></html>`;
    const result = analyzeWebsiteHtml(html, 'https://example.org/');
    expect(result.robotsNoindex).toBe(true);
    expect(result.imagesMissingAlt).toBe(1);
    expect(result.issues).toContain('Robots meta tag blocks indexing');
    expect(result.issues).toContain('Missing meta description');
    expect(result.issues).toContain('Page has multiple H1 headings');
    expect(result.technicalSeoScore).toBeLessThan(50);
  });
});
