import { test, expect } from '@playwright/test';
import pg from 'pg';
import { randomUUID } from 'node:crypto';

const { Pool } = pg;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/hal_test'
});

test('a selected prospect can run and inspect its measured website audit', async ({ page, request }) => {
  test.setTimeout(180000);
  const suffix = randomUUID().replace(/-/g, '');
  const email = `website-audit-e2e-${suffix}@example.test`;
  const password = 'Website-Audit-E2E-Password-42!';
  const businessName = `HAL Audit Fixture ${suffix.slice(0, 8)}`;
  let contractorId = '';
  let leadId = '';
  let auditRequest: Record<string, unknown> | null = null;

  try {
    const registration = await request.post('/api/auth/register', {
      data: { email, password, name: 'Website Audit E2E Workspace' }
    });
    expect(registration.ok()).toBeTruthy();
    const registered = await registration.json();
    contractorId = registered.contractor.id;

    await page.addInitScript(value => {
      localStorage.setItem('halbiz_auth_token', value);
      localStorage.setItem('token', value);
    }, registered.token);

    await page.route('**/api/leads/harvest', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{
        businessName,
        city: 'Kampala',
        serviceType: 'roofing',
        phone: '+256700123456',
        email: `fixture-${suffix}@example.test`,
        websiteUrl: 'https://example.com',
        sourceType: 'e2e_allowlisted_fixture',
        verificationStatus: 'UNVERIFIED_STAGING',
        dnsVerified: false,
        isSynthetic: false,
        notes: 'Deterministic E2E fixture. Audit requests are intercepted and do not call external websites.'
      }])
    }));

    await page.route('**/api/audit/website', async route => {
      auditRequest = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          targetUrl: 'https://example.com/',
          businessName,
          city: 'Kampala',
          niche: 'roofing',
          sslStatus: 'secured',
          dnsResolved: true,
          httpReachable: true,
          httpStatus: 200,
          mobileSpeedScore: 91,
          desktopSpeedScore: 96,
          seoHealthScore: 88,
          seoScoreSource: 'lighthouse_mobile',
          pageSpeedAudit: {
            status: 'measured',
            source: 'Google PageSpeed Insights / Lighthouse',
            mobile: {
              strategy: 'mobile',
              performanceScore: 91,
              seoScore: 88,
              accessibilityScore: 94,
              bestPracticesScore: 96,
              metrics: {
                largestContentfulPaintMs: 1800,
                cumulativeLayoutShift: 0.02,
                interactionToNextPaintMs: 120,
                firstContentfulPaintMs: 900,
                totalBlockingTimeMs: 80,
                speedIndexMs: 1400
              },
              opportunities: ['Serve images in next-generation formats']
            },
            desktop: {
              strategy: 'desktop',
              performanceScore: 96,
              seoScore: 88,
              accessibilityScore: 94,
              bestPracticesScore: 96,
              metrics: {
                largestContentfulPaintMs: 1100,
                cumulativeLayoutShift: 0.01,
                interactionToNextPaintMs: 90,
                firstContentfulPaintMs: 600,
                totalBlockingTimeMs: 30,
                speedIndexMs: 900
              },
              opportunities: []
            }
          },
          technicalSeoStatus: 'measured_homepage',
          technicalSeoAudit: {
            url: 'https://example.com/',
            finalUrl: 'https://example.com/',
            statusCode: 200,
            title: 'Example Business',
            metaDescription: 'A business profile used in a deterministic UI test.',
            canonicalUrl: 'https://example.com/',
            h1Count: 1,
            h1Text: ['Example Business'],
            viewportConfigured: true,
            htmlLang: 'en',
            robotsNoindex: false,
            hasStructuredData: true,
            internalLinkCount: 4,
            externalLinkCount: 1,
            imageCount: 2,
            imagesMissingAlt: 0,
            robotsTxt: 'present',
            sitemap: 'present',
            https: true,
            technicalSeoScore: 88,
            pageSpeed: null,
            pagesCrawled: 1,
            pageAudits: [],
            issues: ['Missing Open Graph image'],
            measuredAt: '2026-12-11T09:00:00.000Z',
            limitations: ['This test uses a mocked provider response.']
          },
          mobileViewportOptimized: true,
          measurementStatus: 'partial',
          measurementSource: 'HAL bounded DNS/HTTP/TLS and PageSpeed test fixture',
          measurementLimitations: [
            'Search rankings and traffic were not measured.',
            'Revenue impact was not measured.'
          ],
          pageSpeedStatus: 'measured',
          identifiedVulnerabilities: ['Missing Open Graph image'],
          recommendedFixes: ['Add a verified Open Graph image.'],
          generatedAt: '2026-12-11T09:00:00.000Z'
        })
      });
    });

    await page.goto('/');
    await page.locator('aside.w-60').getByRole('button', { name: 'Find', exact: true }).click();
    await page.locator('.hal-workspace-shortcuts').getByRole('button', { name: 'Prospects', exact: true }).click();
    await page.getByRole('button', { name: 'Find prospects' }).click();
    await page.getByRole('button', { name: 'EXECUTE SCAN' }).click();
    await expect(page.getByText(businessName, { exact: true }).first()).toBeVisible();

    const ingestPromise = page.waitForResponse(response =>
      response.url().includes('/api/leads/ingest') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Ingest Selected/ }).click();
    const ingestResponse = await ingestPromise;
    expect(ingestResponse.ok()).toBeTruthy();
    const ingestResult = await ingestResponse.json();
    expect(ingestResult.count).toBe(1);
    leadId = ingestResult.leads[0].id;

    await expect(page.locator('h4').filter({ hasText: businessName })).toBeVisible();
    await page.locator('h4').filter({ hasText: businessName }).click();
    await expect(page.getByTestId('lead-website-audit')).toBeVisible();

    const responsePromise = page.waitForResponse(response =>
      response.url().includes('/api/audit/website') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Run website audit' }).click();
    const auditResponse = await responsePromise;
    expect(auditResponse.ok()).toBeTruthy();

    await expect(page.getByText('91/100').first()).toBeVisible();
    await expect(page.getByText('96/100').first()).toBeVisible();
    await expect(page.getByText('Missing Open Graph image')).toBeVisible();
    await expect(page.getByText('Search rankings and traffic were not measured.')).toBeVisible();
    expect(auditRequest).toMatchObject({
      leadId,
      url: 'https://example.com',
      businessName,
      city: 'Kampala',
      niche: 'roofing'
    });
  } finally {
    if (contractorId) {
      await pool.query('DELETE FROM work_events WHERE contractor_id = $1', [contractorId]);
      await pool.query('DELETE FROM work_tasks WHERE contractor_id = $1', [contractorId]);
      if (leadId) await pool.query('DELETE FROM lead_events WHERE lead_id = $1', [leadId]);
      await pool.query('DELETE FROM leads WHERE contractor_id = $1', [contractorId]);
      await pool.query('DELETE FROM audit_logs WHERE contractor_id = $1', [contractorId]);
      await pool.query('DELETE FROM contractors WHERE id = $1', [contractorId]);
    }
    await pool.end().catch(() => {});
  }
});
