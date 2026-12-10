import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const workspaces = [
  ['overview', 'Home'],
  ['leads', 'Find'],
  ['communications', 'Engage'],
  ['landing-studio', 'Build'],
  ['delivery', 'Deliver'],
  ['work-queue', 'Operate'],
];

for (const [tab, title] of workspaces) {
  test(`WCAG accessibility scan for the ${title} workspace`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/?review=1&tab=${tab}`);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const serious = results.violations.filter(issue => issue.impact === 'critical' || issue.impact === 'serious');
    expect(serious, `${title} accessibility violations: ${JSON.stringify(serious.map(issue => ({ id: issue.id, impact: issue.impact, help: issue.help, nodes: issue.nodes.length }))) }`).toEqual([]);
  });
}

test('200% zoom-equivalent reflow preserves keyboard access and page width', async ({ page }) => {
  // A 640 CSS-pixel viewport approximates the layout viewport at 200% zoom on a
  // 1280 CSS-pixel display; this is a reflow check, not an OS browser zoom command.
  await page.setViewportSize({ width: 640, height: 900 });
  await page.goto('/?review=1&tab=leads');
  await expect(page.getByRole('heading', { name: 'Find', exact: true })).toBeVisible();

  await page.keyboard.press('Tab');
  const focusState = await page.evaluate(() => {
    const active = document.activeElement;
    const rect = active ? active.getBoundingClientRect() : null;
    return {
      focused: !!active && active !== document.body,
      outlineStyle: active ? getComputedStyle(active).outlineStyle : 'none',
      left: rect?.left ?? -1,
      right: rect?.right ?? -1,
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
    };
  });
  expect(focusState.focused).toBe(true);
  expect(focusState.right).toBeLessThanOrEqual(focusState.viewportWidth + 1);
  expect(focusState.left).toBeGreaterThanOrEqual(-1);
  expect(focusState.scrollWidth).toBeLessThanOrEqual(focusState.viewportWidth + 1);
});
