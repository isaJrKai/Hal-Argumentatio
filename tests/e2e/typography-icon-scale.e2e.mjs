import { test, expect } from '@playwright/test';

const viewports = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1024, height: 900 },
  { width: 1280, height: 900 },
  { width: 1440, height: 1000 },
];

test('HAL typography and icon proportions stay consistent across breakpoints', async ({ page }) => {
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto('/?review=1&tab=overview');
    await expect(page.locator('.hal-workspace-heading h1')).toBeVisible();
    // TopTelemetryBar is lazy-loaded; wait for its search glyph before measuring its size.
    await expect(page.locator('.hal-global-search-control svg')).toBeAttached();

    const measured = await page.evaluate(() => {
      const styleOf = (selector, property) => {
        const element = document.querySelector(selector);
        return element ? getComputedStyle(element).getPropertyValue(property).trim() : null;
      };
      const rectOf = (selector) => {
        const element = document.querySelector(selector);
        return element ? element.getBoundingClientRect() : null;
      };
      const navIconSelector = window.innerWidth < 768
        ? '.hal-mobile-bottom-nav button svg'
        : '.hal-nav-item-icon';
      const navTargetSelector = '.hal-mobile-bottom-nav button';
      const heading = rectOf('.hal-workspace-heading h1');
      const navTarget = rectOf(navTargetSelector);

      return {
        bodySize: styleOf('body', 'font-size'),
        headingSize: styleOf('.hal-workspace-heading h1', 'font-size'),
        eyebrowSize: styleOf('.hal-workspace-eyebrow', 'font-size'),
        navLabelSize: styleOf('.hal-nav-item-label', 'font-size'),
        navIconWidth: styleOf(navIconSelector, 'width'),
        actionIconWidth: styleOf('.hal-global-search-control svg', 'width'),
        mobileNavTargetHeight: navTarget?.height ?? null,
        headingFits: Boolean(heading && heading.right <= window.innerWidth + 1),
        pageWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
      };
    });

    const mobile = viewport.width < 768;
    expect(measured.bodySize, `body text at ${viewport.width}px`).toBe(mobile ? '16px' : '15px');
    expect(measured.headingSize, `workspace title at ${viewport.width}px`).toBe(mobile ? '20px' : '22px');
    // The generic Workspace eyebrow is intentionally removed to reduce redundant chrome.
    expect(measured.eyebrowSize).toBeNull();
    expect(measured.navLabelSize, `navigation label at ${viewport.width}px`).toBe('14px');
    expect(measured.navIconWidth, `navigation icon at ${viewport.width}px`).toBe('18px');
    expect(measured.actionIconWidth, `global action icon at ${viewport.width}px`).toBe('17px');
    if (mobile) {
      expect(measured.mobileNavTargetHeight, 'mobile navigation hit area').toBeGreaterThanOrEqual(48);
    }
    expect(measured.headingFits, `workspace title should fit at ${viewport.width}px`).toBe(true);
    expect(measured.pageWidth, `page should not overflow at ${viewport.width}px`).toBeLessThanOrEqual(measured.viewportWidth + 1);
  }
});
