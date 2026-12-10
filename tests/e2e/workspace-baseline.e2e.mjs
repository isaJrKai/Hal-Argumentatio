import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const baselineUrl = process.env.HAL_UI_BASELINE_URL;
const viewports = [
  [320, 568], [360, 640], [390, 844], [430, 932],
  [768, 1024], [1024, 768], [1280, 800], [1440, 900],
];
const workspaces = [
  ['overview', 'Home'],
  ['leads', 'Find'],
  ['communications', 'Engage'],
  ['landing-studio', 'Build'],
  ['delivery', 'Deliver'],
  ['work-queue', 'Operate'],
];

test.skip(!baselineUrl, 'Set HAL_UI_BASELINE_URL to capture the live pre-upgrade baseline.');
test('captures the current live production baseline before the upgrade deploys', async ({ page }) => {
  test.setTimeout(360000);
  fs.mkdirSync('audit/ui/BASELINE_SCREENSHOTS', { recursive: true });

  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baselineUrl}/?review=1&tab=overview`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible({ timeout: 45000 });
    const dimensions = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(dimensions.document, `baseline document overflow at ${width}px`).toBeLessThanOrEqual(width + 1);
    expect(dimensions.body, `baseline body overflow at ${width}px`).toBeLessThanOrEqual(width + 1);
    await page.screenshot({ path: `audit/ui/BASELINE_SCREENSHOTS/home-${width}x${height}.png`, fullPage: true });
  }

  for (const [tab, title] of workspaces) {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 800 });
      await page.goto(`${baselineUrl}/?review=1&tab=${tab}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout: 45000 });
      const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(documentWidth, `baseline ${title} overflow at ${width}px`).toBeLessThanOrEqual(width + 1);
      await page.screenshot({ path: `audit/ui/BASELINE_SCREENSHOTS/${tab}-${width}.png`, fullPage: true });
    }
  }
});
