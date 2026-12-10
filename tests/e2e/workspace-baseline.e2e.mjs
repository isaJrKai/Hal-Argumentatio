import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const baselineUrl = process.env.HAL_UI_BASELINE_URL;
const viewports = [
  [320, 568], [360, 640], [390, 844], [430, 932],
  [768, 1024], [1024, 768], [1280, 800], [1440, 900],
];
test.skip(!baselineUrl, 'Set HAL_UI_BASELINE_URL to capture the live pre-upgrade baseline.');
test('captures the current live production baseline before the upgrade deploys', async ({ page }) => {
  test.setTimeout(360000);
  fs.mkdirSync('audit/ui/BASELINE_SCREENSHOTS', { recursive: true });

  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baselineUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    // Render's free production service may be waking from idle on the first request.
    // Allow the real app shell to hydrate without treating a cold start as a layout failure.
    await expect(page.locator('#root')).toBeVisible({ timeout: 120000 });
    await page.waitForFunction(() => (document.querySelector('#root')?.children.length ?? 0) > 0, null, { timeout: 120000 });
    const dimensions = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(dimensions.document, `baseline document overflow at ${width}px`).toBeLessThanOrEqual(width + 1);
    expect(dimensions.body, `baseline body overflow at ${width}px`).toBeLessThanOrEqual(width + 1);
    await page.screenshot({ path: `audit/ui/BASELINE_SCREENSHOTS/home-${width}x${height}.png`, fullPage: true });
  }

  // The live pre-upgrade build does not expose the new workspace URLs or headers.
  // The genuine baseline is therefore its public entry surface at each target width.
});
