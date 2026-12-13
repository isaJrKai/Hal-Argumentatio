import { test, expect } from '@playwright/test';
import fs from 'node:fs';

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

test('captures the shell and checks overflow across the roadmap viewport matrix', async ({ page }) => {
  fs.mkdirSync('audit/ui/AFTER_SCREENSHOTS', { recursive: true });
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto('/?review=1&tab=overview');
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
    const mobileNav = page.getByRole('navigation', { name: 'Primary mobile navigation' });
    if (width < 768) await expect(mobileNav).toBeVisible();
    else await expect(mobileNav).toBeHidden();
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(dimensions.document, `document horizontal overflow at ${width}px`).toBeLessThanOrEqual(width + 1);
    expect(dimensions.body, `body horizontal overflow at ${width}px`).toBeLessThanOrEqual(width + 1);
    await page.screenshot({ path: `audit/ui/AFTER_SCREENSHOTS/home-${width}x${height}.png`, fullPage: true });
  }
});

test('captures each workspace at phone, tablet and desktop widths and verifies URL history', async ({ page }) => {
  fs.mkdirSync('audit/ui/AFTER_SCREENSHOTS', { recursive: true });
  for (const [tab, title] of workspaces) {
    for (const width of [390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : width < 1024 ? 1024 : 900 });
      await page.goto(`/?review=1&tab=${tab}`);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(page.getByText('Loading workspace module…')).toBeHidden();
      if (tab === 'delivery') await expect(page.getByText('Loading client projects…')).toBeHidden();
      const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth }));
      expect(dimensions.document, `${title} overflow at ${width}px`).toBeLessThanOrEqual(width + 1);
      await page.screenshot({ path: `audit/ui/AFTER_SCREENSHOTS/${tab}-${width}.png`, fullPage: true });
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?review=1&tab=leads');
  await expect(page.getByRole('heading', { name: 'Find', exact: true })).toBeVisible();
  await page.locator('.hal-workspace-shortcuts').getByRole('button', { name: 'Sales pipeline' }).click();
  await expect(page).toHaveURL(/tab=board/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Find', exact: true })).toBeVisible();
});


test('lets desktop operators hide and restore the primary sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?review=1&tab=overview');
  const sidebar = page.locator('#hal-primary-sidebar');
  await expect(sidebar).toBeVisible();
  await page.getByRole('button', { name: 'Hide sidebar' }).click();
  await expect(sidebar).toBeHidden();
  await page.getByRole('button', { name: 'Show sidebar' }).click();
  await expect(sidebar).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Hide sidebar' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Primary mobile navigation' })).toBeVisible();
});
