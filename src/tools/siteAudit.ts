import { z } from 'zod';
import type { Claim, EvidenceRecord, ToolContext, ToolDefinition, ToolResult } from './types';

const auditInputSchema = z.object({
  url: z.string().url().max(2048),
});

const claimSchema = <T extends z.ZodTypeAny>(valueSchema: T) => z.object({
  value: valueSchema,
  evidenceIds: z.array(z.string().uuid()),
  asOf: z.string().datetime(),
  isEstimate: z.boolean(),
});

const auditOutputSchema = z.object({
  observedAt: z.string().datetime(),
  requestedUrl: claimSchema(z.string()),
  finalUrl: claimSchema(z.string()),
  httpStatus: claimSchema(z.number().int()),
  responseTimeMs: claimSchema(z.number().nonnegative()),
  contentType: claimSchema(z.string().nullable()),
  pageBytes: claimSchema(z.number().int().nonnegative()),
  title: claimSchema(z.string().nullable()),
  metaDescription: claimSchema(z.string().nullable()),
  canonicalUrl: claimSchema(z.string().nullable()),
  robotsDirectives: claimSchema(z.string().nullable()),
  h1Count: claimSchema(z.number().int().nonnegative()),
  structuredDataStatus: claimSchema(z.enum(['valid', 'invalid', 'absent', 'not_html'])),
  redirectCount: claimSchema(z.number().int().nonnegative()),
  redirectChain: claimSchema(z.array(z.object({ url: z.string(), status: z.number().int() }))),
  robotsTxtStatus: claimSchema(z.number().int()).optional(),
  sitemapStatus: claimSchema(z.number().int()).optional(),
  checkedInternalLinks: claimSchema(z.number().int().nonnegative().nullable()),
  brokenInternalLinks: claimSchema(z.array(z.object({ url: z.string(), status: z.number().int() })).nullable()),
  notMeasured: z.array(z.string()),
});

export type SiteAuditOutput = z.infer<typeof auditOutputSchema>;

function safeDisplayUrl(input: string): string {
  const url = new URL(input);
  url.username = '';
  url.password = '';
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/key|token|secret|password|auth|signature|credential|api.?key/i.test(key)) {
      url.searchParams.set(key, '[REDACTED]');
    }
  }
  return url.toString();
}

function claim<T>(value: T, evidence: EvidenceRecord[]): Claim<T> {
  return {
    value,
    evidenceIds: [...new Set(evidence.map((item) => item.id))],
    asOf: new Date().toISOString(),
    isEstimate: false,
  };
}

function matchOne(source: string, expression: RegExp): string | null {
  const match = expression.exec(source);
  return match?.[1]?.trim() ?? null;
}

function extractHtmlFacts(html: string, pageUrl: string): {
  title: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  robotsDirectives: string | null;
  h1Count: number;
  structuredDataStatus: 'valid' | 'invalid' | 'absent';
  internalLinks: string[];
} {
  const title = matchOne(html, /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  const metaDescription = matchOne(
    html,
    /<meta\b(?=[^>]*\bname\s*=\s*["']description["'])(?=[^>]*\bcontent\s*=\s*["']([^"']*)["'])[^>]*>/i,
  );
  const canonicalRaw = matchOne(
    html,
    /<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])(?=[^>]*\bhref\s*=\s*["']([^"']*)["'])[^>]*>/i,
  );
  const robotsDirectives = matchOne(
    html,
    /<meta\b(?=[^>]*\bname\s*=\s*["']robots["'])(?=[^>]*\bcontent\s*=\s*["']([^"']*)["'])[^>]*>/i,
  );
  let canonicalUrl: string | null = null;
  if (canonicalRaw) {
    try { canonicalUrl = safeDisplayUrl(new URL(canonicalRaw, pageUrl).toString()); } catch { canonicalUrl = null; }
  }
  const h1Count = [...html.matchAll(/<h1\b/gi)].length;
  const jsonLdBlocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)];
  let structuredDataStatus: 'valid' | 'invalid' | 'absent' = 'absent';
  if (jsonLdBlocks.length > 0) {
    structuredDataStatus = jsonLdBlocks.every((block) => {
      try { JSON.parse((block[1] ?? '').trim()); return true; } catch { return false; }
    }) ? 'valid' : 'invalid';
  }

  const origin = new URL(pageUrl).origin;
  const internalLinks = [...html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'#]+)["'][^>]*>/gi)]
    .map((match) => match[1])
    .flatMap((href) => {
      try {
        const resolved = new URL(href, pageUrl);
        if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return [];
        if (resolved.origin !== origin) return [];
        resolved.hash = '';
        return [resolved.toString()];
      } catch { return []; }
    });
  return { title, metaDescription, canonicalUrl, robotsDirectives, h1Count, structuredDataStatus, internalLinks: [...new Set(internalLinks)] };
}

export const siteAuditTool: ToolDefinition<z.infer<typeof auditInputSchema>, SiteAuditOutput> = {
  id: 'site_audit',
  version: 1,
  name: 'Website technical audit',
  description: 'Measures one public webpage, its technical SEO metadata and a bounded sample of same-origin links. Does not measure rankings, traffic, backlinks, Core Web Vitals or full-site coverage.',
  truthMode: 'measured',
  capability: 'tool.site_audit.run',
  risk: 'read',
  requiresApproval: false,
  category: 'web',
  inputSchema: auditInputSchema,
  outputSchema: auditOutputSchema,
  limits: {
    timeoutMs: 30_000,
    maxAttempts: 1,
    maxConcurrency: 4,
    rateLimitPerMinute: 20,
    maxCostUnits: 24,
  },
  cache: { enabled: true, ttlSeconds: 86_400, keyFields: ['url'] },
  dependencies: [],
  async run(input, context: ToolContext): Promise<ToolResult<SiteAuditOutput>> {
    const requested = new URL(input.url);
    if (requested.protocol !== 'http:' && requested.protocol !== 'https:') {
      return { status: 'invalid_input', issues: [{ path: ['url'], code: 'invalid_url_scheme', message: 'Only HTTP and HTTPS URLs are supported.' }] };
    }
    if (requested.username || requested.password) {
      return { status: 'invalid_input', issues: [{ path: ['url'], code: 'embedded_credentials', message: 'URLs containing embedded credentials are not accepted.' }] };
    }

    const notMeasured: string[] = [];
    const started = Date.now();
    let page;
    try {
      page = await context.fetch.request(safeDisplayUrl(input.url), {
        method: 'GET',
        timeoutMs: 8_000,
        maxBytes: 2 * 1024 * 1024,
        ttlSeconds: 86_400,
        source: 'http_fetch',
      });
    } catch (error) {
      return {
        status: 'unavailable',
        provider: 'http_fetch',
        reason: error instanceof Error ? error.message : 'The page could not be fetched.',
        retryable: true,
      };
    }
    const responseTimeMs = Math.max(0, Date.now() - started);
    const pageEvidence = page.evidenceRecords;
    const pageUrl = safeDisplayUrl(page.redirectChain.at(-1)?.url ?? input.url);
    const facts = extractHtmlFacts(page.body, pageUrl);
    const contentType = page.headers['content-type'] ?? null;
    if (!contentType?.toLowerCase().includes('text/html')) {
      notMeasured.push('HTML metadata, headings, structured data and internal links: response was not identified as text/html.');
    }

    const optionalEvidence: EvidenceRecord[] = [];
    let robotsTxtStatus: number | undefined;
    let sitemapStatus: number | undefined;
    let robotsBody = '';
  let robotsEvidence: EvidenceRecord[] = [];
  let sitemapEvidence: EvidenceRecord[] = [];
    try {
      const robotsUrl = new URL('/robots.txt', pageUrl).toString();
      const robots = await context.fetch.request(robotsUrl, {
        method: 'GET', timeoutMs: 5_000, maxBytes: 256 * 1024, ttlSeconds: 86_400, source: 'http_fetch',
      });
      robotsTxtStatus = robots.status;
      robotsBody = robots.body;
      robotsEvidence = robots.evidenceRecords;
      optionalEvidence.push(...robots.evidenceRecords);
    } catch (error) {
      notMeasured.push(`robots.txt: ${error instanceof Error ? error.message : 'fetch failed'}`);
    }

    const sitemapLocation = robotsBody.match(/^\s*Sitemap:\s*(\S+)/im)?.[1];
    try {
      const sitemapUrl = sitemapLocation
        ? new URL(sitemapLocation, pageUrl).toString()
        : new URL('/sitemap.xml', pageUrl).toString();
      const sitemap = await context.fetch.request(sitemapUrl, {
        method: 'GET', timeoutMs: 5_000, maxBytes: 512 * 1024, ttlSeconds: 86_400, source: 'http_fetch',
      });
      sitemapStatus = sitemap.status;
      sitemapEvidence = sitemap.evidenceRecords;
      optionalEvidence.push(...sitemap.evidenceRecords);
    } catch (error) {
      notMeasured.push(`sitemap.xml: ${error instanceof Error ? error.message : 'fetch failed'}`);
    }

    const linkEvidence: EvidenceRecord[] = [];
    let checkedLinkCount = 0;
    const brokenInternalLinks: Array<{ url: string; status: number }> = [];
    const linkSample = facts.internalLinks.slice(0, 12);
    if (facts.internalLinks.length > linkSample.length) {
      notMeasured.push(`Internal links: checked a bounded sample of ${linkSample.length} from ${facts.internalLinks.length} same-origin links.`);
    }
    for (const link of linkSample) {
      try {
        const checked = await context.fetch.request(link, {
          method: 'HEAD', timeoutMs: 4_000, maxBytes: 1_024, ttlSeconds: 3_600, source: 'http_fetch',
        });
        linkEvidence.push(...checked.evidenceRecords);
        checkedLinkCount += 1;
        if (checked.status >= 400) brokenInternalLinks.push({ url: safeDisplayUrl(link), status: checked.status });
      } catch (error) {
        notMeasured.push(`Internal link ${safeDisplayUrl(link)}: ${error instanceof Error ? error.message : 'check failed'}`);
      }
    }

    const allEvidence = [...pageEvidence, ...optionalEvidence, ...linkEvidence];
    if (linkSample.length > 0 && checkedLinkCount === 0) {
      notMeasured.push('Internal link health: no link probe returned a response.');
    }

    const main = pageEvidence;
    const auditAsOf = new Date().toISOString();
    const output: SiteAuditOutput = {
      observedAt: auditAsOf,
      requestedUrl: claim(safeDisplayUrl(input.url), main),
      finalUrl: claim(pageUrl, main),
      httpStatus: claim(page.status, main),
      responseTimeMs: claim(responseTimeMs, main),
      contentType: claim(contentType, main),
      pageBytes: claim(Buffer.byteLength(page.body, 'utf8'), main),
      title: claim(contentType?.toLowerCase().includes('text/html') ? facts.title : null, main),
      metaDescription: claim(contentType?.toLowerCase().includes('text/html') ? facts.metaDescription : null, main),
      canonicalUrl: claim(contentType?.toLowerCase().includes('text/html') ? facts.canonicalUrl : null, main),
      robotsDirectives: claim(contentType?.toLowerCase().includes('text/html') ? facts.robotsDirectives : null, main),
      h1Count: claim(contentType?.toLowerCase().includes('text/html') ? facts.h1Count : null, main),
      structuredDataStatus: claim(contentType?.toLowerCase().includes('text/html') ? facts.structuredDataStatus : 'not_html', main),
      redirectCount: claim(Math.max(0, page.redirectChain.length - 1), main),
      redirectChain: claim(page.redirectChain.map((item) => ({ url: safeDisplayUrl(item.url), status: item.status })), pageEvidence),
      checkedInternalLinks: claim(checkedLinkCount > 0 ? checkedLinkCount : null, linkEvidence.length ? linkEvidence : main),
      brokenInternalLinks: claim(checkedLinkCount > 0 ? brokenInternalLinks : null, linkEvidence.length ? linkEvidence : main),
      notMeasured,
    };
    if (robotsTxtStatus !== undefined) output.robotsTxtStatus = claim(robotsTxtStatus, robotsEvidence);
    if (sitemapStatus !== undefined) output.sitemapStatus = claim(sitemapStatus, sitemapEvidence);
    return { status: 'ok', output, evidence: allEvidence, costUnits: allEvidence.length };
  },
};
