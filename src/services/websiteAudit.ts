import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { isPubliclyRoutableIp } from '../lib/networkVerification';

export interface PageSpeedStrategySummary {
  strategy: 'mobile' | 'desktop';
  performanceScore: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  bestPracticesScore: number | null;
  metrics: {
    largestContentfulPaintMs: number | null;
    cumulativeLayoutShift: number | null;
    interactionToNextPaintMs: number | null;
    firstContentfulPaintMs: number | null;
    totalBlockingTimeMs: number | null;
    speedIndexMs: number | null;
  };
  opportunities: string[];
}
export interface PageSpeedAuditSummary {
  status: 'measured' | 'partial' | 'unavailable';
  source: 'Google PageSpeed Insights / Lighthouse';
  mobile: PageSpeedStrategySummary | null;
  desktop: PageSpeedStrategySummary | null;
  measuredAt: string;
  limitations: string[];
}

export interface WebsitePageAudit {
  url: string;
  finalUrl: string;
  statusCode: number;
  title: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  h1Count: number;
  h1Text: string[];
  viewportConfigured: boolean;
  htmlLang: string | null;
  robotsNoindex: boolean;
  hasStructuredData: boolean;
  internalLinkCount: number;
  externalLinkCount: number;
  imageCount: number;
  imagesMissingAlt: number;
  robotsTxt: 'present' | 'missing' | 'unavailable';
  sitemap: 'present' | 'missing' | 'unavailable';
  https: boolean;
  technicalSeoScore: number;
  pageSpeed: PageSpeedAuditSummary;
  pagesCrawled: number;
  pageAudits: Array<{ url: string; statusCode: number; technicalSeoScore: number | null; issues: string[] }>;
  issues: string[];
  measuredAt: string;
  limitations: string[];
}

type FetchResult = { statusCode: number; headers: http.IncomingHttpHeaders; body: string; url: string };

function decodeHtml(value: string): string {
  return value.replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&nbsp;/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
function attr(tag: string, name: string): string | null {
  const attributes = tag.matchAll(/([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g);
  for (const match of attributes) {
    if (match[1].toLowerCase() === name.toLowerCase()) {
      return (match[2] ?? match[3] ?? match[4] ?? '').trim() || null;
    }
  }
  return null;
}

export function analyzeWebsiteHtml(html: string, baseUrl: string) {
  const title = decodeHtml(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '') || null;
  const metaTags = [...html.matchAll(/<meta\b[^>]*>/gi)].map(match => match[0]);
  const descriptionTag = metaTags.find(tag => /\bname\s*=\s*["']description["']/i.test(tag));
  const robotsTag = metaTags.find(tag => /\bname\s*=\s*["']robots["']/i.test(tag));
  const viewportTag = metaTags.find(tag => /\bname\s*=\s*["']viewport["']/i.test(tag));
  const metaDescription = descriptionTag ? attr(descriptionTag, 'content') : null;
  const robots = robotsTag ? (attr(robotsTag, 'content') || '').toLowerCase() : '';
  const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)].map(match => match[0]).find(tag => /\brel\s*=\s*["']canonical["']/i.test(tag));
  const canonicalRaw = canonicalTag ? attr(canonicalTag, 'href') : null;
  let canonicalUrl: string | null = null;
  try { canonicalUrl = canonicalRaw ? new URL(canonicalRaw, baseUrl).toString() : null; } catch { canonicalUrl = null; }
  const h1Text = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(match => decodeHtml(match[1])).filter(Boolean);
  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map(match => match[0]);
  const anchors = [...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(match => match[1]);
  const base = new URL(baseUrl);
  const internalLinkCount = anchors.filter(href => { try { return new URL(href, base).hostname === base.hostname; } catch { return false; } }).length;
  const externalLinkCount = anchors.filter(href => { try { return new URL(href, base).hostname !== base.hostname; } catch { return false; } }).length;
  const structuredData = /application\/ld\+json/i.test(html) || /itemscope/i.test(html);
  const htmlLang = html.match(/<html\b[^>]*>/i)?.[0] ? attr(html.match(/<html\b[^>]*>/i)![0], 'lang') : null;
  const issues: string[] = [];
  const checks = [
    { pass: !!title, issue: 'Missing page title' },
    { pass: !!metaDescription, issue: 'Missing meta description' },
    { pass: h1Text.length === 1, issue: h1Text.length === 0 ? 'Missing H1 heading' : 'Page has multiple H1 headings' },
    { pass: !!canonicalUrl, issue: 'Missing canonical URL' },
    { pass: !!viewportTag, issue: 'Missing mobile viewport declaration' },
    { pass: !robots.includes('noindex'), issue: 'Robots meta tag blocks indexing' },
    { pass: structuredData, issue: 'No structured data detected' },
    { pass: images.every(tag => !!attr(tag, 'alt')), issue: 'One or more images are missing alt text' },
    { pass: !!htmlLang, issue: 'Missing document language declaration' }
  ];
  checks.filter(check => !check.pass).forEach(check => issues.push(check.issue));
  const technicalSeoScore = Math.round(checks.filter(check => check.pass).length / checks.length * 100);
  return {
    title, metaDescription, canonicalUrl, h1Count: h1Text.length, h1Text,
    viewportConfigured: !!viewportTag, htmlLang, robotsNoindex: robots.includes('noindex'),
    hasStructuredData: structuredData, internalLinkCount, externalLinkCount,
    imageCount: images.length, imagesMissingAlt: images.filter(tag => !attr(tag, 'alt')).length,
    technicalSeoScore, issues
  };
}

export function extractPageSpeedSummary(payload: any, strategy: 'mobile' | 'desktop'): PageSpeedStrategySummary | null {
  const lighthouse = payload?.lighthouseResult;
  if (!lighthouse || typeof lighthouse !== 'object') return null;
  const categories = lighthouse.categories || {};
  const audits = lighthouse.audits || {};
  const score = (key: string): number | null => {
    const value = categories[key]?.score;
    return typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) : null;
  };
  const metric = (key: string): number | null => {
    const value = audits[key]?.numericValue;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  const opportunities = Object.values(audits as Record<string, any>)
    .filter(audit => audit?.details?.type === 'opportunity' && typeof audit.score === 'number' && audit.score < 1)
    .map(audit => typeof audit.title === 'string' ? audit.title : '')
    .filter(Boolean)
    .slice(0, 8);
  return {
    strategy,
    performanceScore: score('performance'),
    seoScore: score('seo'),
    accessibilityScore: score('accessibility'),
    bestPracticesScore: score('best-practices'),
    metrics: {
      largestContentfulPaintMs: metric('largest-contentful-paint'),
      cumulativeLayoutShift: metric('cumulative-layout-shift'),
      interactionToNextPaintMs: metric('interaction-to-next-paint'),
      firstContentfulPaintMs: metric('first-contentful-paint'),
      totalBlockingTimeMs: metric('total-blocking-time'),
      speedIndexMs: metric('speed-index')
    },
    opportunities
  };
}

async function runPageSpeedStrategy(url: string, strategy: 'mobile' | 'desktop'): Promise<PageSpeedStrategySummary> {
  const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  endpoint.searchParams.set('url', url);
  endpoint.searchParams.set('strategy', strategy);
  for (const category of ['performance', 'accessibility', 'best-practices', 'seo']) endpoint.searchParams.append('category', category);
  const apiKey = process.env.GOOGLE_PAGESPEED_API_KEY;
  if (apiKey) endpoint.searchParams.set('key', apiKey);
  const response = await fetch(endpoint, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`PageSpeed API returned HTTP ${response.status} for ${strategy}.`);
  const raw = await response.text();
  if (raw.length > 5_000_000) throw new Error('PageSpeed response exceeded the 5 MB limit.');
  const payload = JSON.parse(raw);
  const summary = extractPageSpeedSummary(payload, strategy);
  if (!summary) throw new Error(`PageSpeed returned no Lighthouse result for ${strategy}.`);
  return summary;
}

async function runPageSpeed(url: string): Promise<PageSpeedAuditSummary> {
  const [mobileResult, desktopResult] = await Promise.allSettled([
    runPageSpeedStrategy(url, 'mobile'),
    runPageSpeedStrategy(url, 'desktop')
  ]);
  const mobile = mobileResult.status === 'fulfilled' ? mobileResult.value : null;
  const desktop = desktopResult.status === 'fulfilled' ? desktopResult.value : null;
  const status = mobile && desktop ? 'measured' : mobile || desktop ? 'partial' : 'unavailable';
  return {
    status,
    source: 'Google PageSpeed Insights / Lighthouse',
    mobile,
    desktop,
    measuredAt: new Date().toISOString(),
    limitations: [
      'Scores and lab metrics come from Lighthouse runs, not a guarantee of real-user field performance.',
      'Interaction to Next Paint may be unavailable in some Lighthouse/API versions.',
      'A failed or rate-limited PageSpeed request is reported as unavailable; no score is inferred.'
    ]
  };
}

async function fetchPinned(url: URL, timeoutMs = 4000): Promise<FetchResult> {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || isIP(url.hostname) || !['', '80', '443'].includes(url.port)) {
    throw new Error('Only public HTTP/HTTPS domain URLs on standard ports are allowed.');
  }
  const answers = await dns.lookup(url.hostname, { all: true, verbatim: true });
  if (!answers.length || answers.some(answer => !isPubliclyRoutableIp(answer.address))) {
    throw new Error('Target resolves to a private, reserved, or otherwise non-public network address.');
  }
  const address = answers[0].address;
  const transport = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = transport.request({
      protocol: url.protocol, hostname: url.hostname, port: url.port || undefined,
      path: url.pathname + url.search, method: 'GET', agent: false,
      servername: url.protocol === 'https:' ? url.hostname : undefined,
      headers: { Host: url.host, 'User-Agent': 'HAL-Website-Audit/1.0', Accept: 'text/html,text/plain,application/xml;q=0.9,*/*;q=0.1' },
      lookup: (_host: string, _options: unknown, callback: (error: NodeJS.ErrnoException | null, address: string, family: number) => void) => callback(null, address, isIP(address))
    } as any, response => {
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 1_000_000) request.destroy(new Error('Response exceeded the 1 MB audit limit.'));
        else chunks.push(chunk);
      });
      response.on('end', () => resolve({ statusCode: response.statusCode || 0, headers: response.headers, body: Buffer.concat(chunks).toString('utf8'), url: url.toString() }));
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('Website audit request timed out.')));
    request.on('error', reject);
    request.end();
  });
}

async function safeGet(rawUrl: string): Promise<FetchResult> {
  let current = new URL(rawUrl);
  for (let hop = 0; hop <= 3; hop++) {
    const result = await fetchPinned(current);
    if ([301, 302, 303, 307, 308].includes(result.statusCode)) {
      const location = result.headers.location;
      if (!location) return result;
      if (hop === 3) throw new Error('Website redirect limit exceeded.');
      current = new URL(location, current);
      continue;
    }
    return result;
  }
  throw new Error('Website redirect limit exceeded.');
}

export function extractSitemapUrls(xml: string, originUrl: string, limit = 5): string[] {
  const origin = new URL(originUrl).origin;
  const urls: string[] = [];
  for (const match of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) {
    const raw = match[1].replace(/&amp;/gi, '&').trim();
    try {
      const parsed = new URL(raw, originUrl);
      if (parsed.origin !== origin || !['http:', 'https:'].includes(parsed.protocol)) continue;
      parsed.hash = '';
      if (!urls.includes(parsed.toString())) urls.push(parsed.toString());
      if (urls.length >= Math.max(1, Math.min(5, limit))) break;
    } catch { /* Ignore malformed sitemap locations. */ }
  }
  return urls;
}

export function parseRobotsDisallowRules(body: string): string[] {
  const rules: string[] = [];
  for (const block of body.split(/\\r?\\n\\s*\\r?\\n/)) {
    const lines = block.split(/\\r?\\n/).map(line => line.trim());
    const agents = lines.filter(line => /^user-agent:/i.test(line)).map(line => line.split(':').slice(1).join(':').trim().toLowerCase());
    if (!agents.includes('*') && !agents.includes('hal-website-audit')) continue;
    for (const line of lines) {
      if (!/^disallow:/i.test(line)) continue;
      const path = line.split(':').slice(1).join(':').trim();
      if (path) rules.push(path);
    }
  }
  return [...new Set(rules)];
}

function isAllowedByRobots(path: string, rules: string[]): boolean {
  return !rules.some(rule => {
    const escaped = rule.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&').replace(/\\*/g, '.*').replace(/\\$$/, '$');
    try { return new RegExp('^' + escaped).test(path); } catch { return path.startsWith(rule); }
  });
}

async function readTextFile(url: URL): Promise<{ status: 'present' | 'missing' | 'unavailable'; body: string }> {
  try {
    const result = await safeGet(url.toString());
    if (result.statusCode >= 200 && result.statusCode < 300) return { status: 'present', body: result.body };
    if (result.statusCode === 404 || result.statusCode === 410) return { status: 'missing', body: '' };
    return { status: 'unavailable', body: '' };
  } catch { return { status: 'unavailable', body: '' }; }
}

async function crawlSitemapPages(sitemapXml: string, originUrl: URL, homepageUrl: string, disallowRules: string[]) {
  try {
    if (/<sitemapindex\\b/i.test(sitemapXml) || !/<urlset\\b/i.test(sitemapXml)) return [];
    const urls = extractSitemapUrls(sitemapXml, originUrl.toString(), 5)
      .filter(url => new URL(url).toString() !== homepageUrl)
      .filter(url => isAllowedByRobots(new URL(url).pathname, disallowRules));
    const results = await Promise.allSettled(urls.map(async url => {
      const response = await safeGet(url);
      const final = new URL(response.url);
      if (final.origin !== originUrl.origin) return null;
      const type = String(response.headers['content-type'] || '').toLowerCase();
      if (!type.includes('text/html') && !type.includes('application/xhtml')) {
        return { url: response.url, statusCode: response.statusCode, technicalSeoScore: null, issues: ['Sitemap URL did not return HTML.'] };
      }
      const pageMetrics = analyzeWebsiteHtml(response.body, response.url);
      const issues = [...pageMetrics.issues];
      if (response.statusCode >= 400) issues.unshift(`Page returned HTTP ${response.statusCode}`);
      return { url: response.url, statusCode: response.statusCode, technicalSeoScore: response.statusCode >= 400 ? Math.max(0, pageMetrics.technicalSeoScore - 20) : pageMetrics.technicalSeoScore, issues };
    }));
    return results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
  } catch {
    return [];
  }
}

export async function auditPublicWebsite(rawUrl: string): Promise<WebsitePageAudit> {
  const candidate = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : 'https://' + rawUrl.trim();
  let initial: URL;
  try { initial = new URL(candidate); } catch { throw new Error('Enter a valid website URL.'); }
  if (!['http:', 'https:'].includes(initial.protocol) || initial.username || initial.password || isIP(initial.hostname)) {
    throw new Error('Only public HTTP/HTTPS domain names are supported.');
  }
  const page = await safeGet(initial.toString());
  const contentType = String(page.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
    throw new Error('The target did not return an HTML page that HAL can inspect.');
  }
  const metrics = analyzeWebsiteHtml(page.body, page.url);
  const finalUrl = new URL(page.url);
  const [robotsResult, sitemapResult] = await Promise.all([
    readTextFile(new URL('/robots.txt', finalUrl)),
    readTextFile(new URL('/sitemap.xml', finalUrl))
  ]);
  const robotsTxt = robotsResult.status;
  const sitemap = sitemapResult.status;
  const robotsDisallowRules = parseRobotsDisallowRules(robotsResult.body);
  const sitemapPages = sitemap === 'present' && robotsTxt !== 'unavailable'
    ? await crawlSitemapPages(sitemapResult.body, finalUrl, page.url, robotsDisallowRules)
    : [];
  const pageAudits = [
    { url: page.url, statusCode: page.statusCode, technicalSeoScore: metrics.technicalSeoScore, issues: [...metrics.issues] },
    ...sitemapPages
  ];
  const measuredScores = pageAudits.map(item => item.technicalSeoScore).filter((score): score is number => score != null);
  const averageTechnicalSeoScore = measuredScores.length
    ? Math.round(measuredScores.reduce((sum, score) => sum + score, 0) / measuredScores.length)
    : metrics.technicalSeoScore;
  const issues = [
    ...metrics.issues,
    ...sitemapPages.flatMap(item => item.issues.map(issue => `${new URL(item.url).pathname}: ${issue}`))
  ];
  const pageSpeed = await runPageSpeed(finalUrl.toString());
  if (robotsTxt === 'missing') issues.push('robots.txt was not found');
  if (sitemap === 'missing') issues.push('sitemap.xml was not found');
  if (robotsTxt === 'unavailable') issues.push('robots.txt could not be inspected; additional sitemap crawling was skipped');
  return {
    url: initial.toString(), finalUrl: page.url, statusCode: page.statusCode,
    ...metrics, technicalSeoScore: Math.max(0, Math.round(averageTechnicalSeoScore - (robotsTxt === 'missing' ? 3 : 0) - (sitemap === 'missing' ? 3 : 0))), issues, robotsTxt, sitemap, https: finalUrl.protocol === 'https:', pageSpeed, pagesCrawled: pageAudits.length, pageAudits,
    measuredAt: new Date().toISOString(),
    limitations: ['This is a bounded crawl of the homepage plus up to four same-origin HTML pages listed in the root sitemap; it is not a full-site crawl.', 'PageSpeed and Lighthouse scores are lab measurements, not guaranteed real-user field performance; INP may be unavailable depending on the Lighthouse version.', 'Lighthouse accessibility checks are automated signals, not a complete accessibility conformance certification.', 'Search rankings, traffic, conversion, lead-loss and revenue impact were not measured.', 'Only the origin-root robots.txt and sitemap.xml were checked; nested sitemap indexes are not crawled.']
  };
}
