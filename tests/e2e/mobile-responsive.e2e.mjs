import { test, expect } from '@playwright/test';

const mobileWidths = [320, 360, 390, 430];

async function openReviewWorkspace(page, width) {
  await page.setViewportSize({ width, height: 844 });
  await page.goto('/?review=1');
  await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Primary mobile navigation' })).toBeVisible();
}

const WORKSPACE_FOR_SECTION = {
  Today: 'Home',
  Prospects: 'Find',
  'Sales pipeline': 'Find',
  'Territory map': 'Find',
  Outreach: 'Engage',
  Campaigns: 'Engage',
  'Deal notes': 'Engage',
  'Landing pages': 'Build',
  'Lead capture forms': 'Build',
  'Email designer': 'Build',
  'Creative studio': 'Build',
  'ROI calculators': 'Build',
  'Client reports': 'Build',
  Documents: 'Build',
  Contracts: 'Build',
  'Client work': 'Deliver',
  Tasks: 'Operate',
  'Work history': 'Operate',
  Schedules: 'Operate',
  Connections: 'Settings',
  Money: 'Business',
  Notifications: 'Home',
  Insights: 'Business',
  'Revenue intelligence': 'Business',
  Team: 'Operate',
  Settings: 'Settings',
  Missions: 'Operate',
  'Operating loop': 'Operate',
  'Decision engine': 'Operate',
  'Company vault': 'Operate',
  'Verified tools': 'Operate',
  'Operating guide': 'Operate',
  'System status': 'Operate',
};

async function chooseMobileNavigation(page, label) {
  const workspace = WORKSPACE_FOR_SECTION[label] || label;
  const primaryNav = page.getByRole('navigation', { name: 'Primary mobile navigation' });

  if (workspace === 'Operate' || workspace === 'Business' || workspace === 'Settings') {
    await primaryNav.getByRole('button', { name: 'More workspaces and tools' }).click();
    const drawer = page.getByRole('dialog', { name: 'Main navigation' });
    await expect(drawer).toBeVisible();
    const destination = workspace;
    await drawer.getByRole('button', { name: destination, exact: true }).click();
    await expect(drawer).toBeHidden();
  } else {
    await primaryNav.getByRole('button', { name: workspace, exact: true }).click();
  }

  if (label !== workspace) {
    const shortcuts = page.locator('.hal-workspace-shortcuts');
    await expect(shortcuts).toBeVisible();
    let section = shortcuts.getByRole('button', { name: label, exact: true });
    if (await section.count() === 0) {
      await shortcuts.getByRole('button', { name: /^More \\(/ }).click();
      section = shortcuts.getByRole('button', { name: label, exact: true });
    }
    await section.scrollIntoViewIfNeeded();
    await section.click();
    await expect(section).toHaveAttribute('aria-current', 'page');
  }
}

async function openAssistantOverlay(page) {
  const launch = page.getByRole('button', { name: 'Ask HAL', exact: true });
  await expect(launch).toBeVisible();
  await launch.click();
  const dialog = page.getByRole('dialog', { name: 'HAL assistant' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.hal-chat-composer')).toBeVisible();
  return dialog;
}

async function expectNoPageOverflow(page, width) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  expect(dimensions.viewport, `viewport should be ${width}px`).toBe(width);
  expect(dimensions.document, `document overflow at ${width}px: ${JSON.stringify(dimensions)}`).toBeLessThanOrEqual(width + 1);
  expect(dimensions.body, `body overflow at ${width}px: ${JSON.stringify(dimensions)}`).toBeLessThanOrEqual(width + 1);
}

for (const width of mobileWidths) {
  test(`mobile navigation and Maps remain usable without horizontal page overflow at ${width}px`, async ({ page }) => {
    await openReviewWorkspace(page, width);
    await chooseMobileNavigation(page, 'Territory map');
    await expect(page.getByText('TERRITORY LEDGER LIST')).toBeVisible({ timeout: 30000 });
    const mapCanvas = page.locator('.hal-map-canvas');
    await expect(mapCanvas).toBeVisible();
    const mapBounds = await mapCanvas.boundingBox();
    expect(mapBounds).not.toBeNull();
    expect(mapBounds.width, `map should fit ${width}px viewport`).toBeLessThanOrEqual(width + 1);
    expect(mapBounds.height, 'mobile map should stay within the compact workspace height').toBeLessThanOrEqual(421);
    await expectNoPageOverflow(page, width);
  });

  test(`contextual HAL assistant opens as a dismissible overlay at ${width}px`, async ({ page }) => {
    await openReviewWorkspace(page, width);
    const dialog = await openAssistantOverlay(page);
    const composer = dialog.locator('.hal-chat-composer');
    await expect(composer).toBeVisible();
    const composerBounds = await composer.boundingBox();
    expect(composerBounds).not.toBeNull();
    expect(composerBounds.width, `chat composer should fit ${width}px viewport`).toBeLessThanOrEqual(width + 1);
    const openHistory = dialog.getByRole('button', { name: 'Open chat history' });
    await expect(openHistory).toBeVisible();
    await openHistory.click();
    await expect(dialog.getByRole('button', { name: 'Close chat history' }).last()).toBeVisible();
    await dialog.getByRole('button', { name: 'Close chat history' }).last().click();
    await expect(openHistory).toBeVisible();
    await dialog.getByRole('button', { name: 'Close HAL assistant' }).click();
    await expect(dialog).toBeHidden();
    await expectNoPageOverflow(page, width);
  });
}

test('desktop workspace keeps its wide layout without horizontal page overflow', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?review=1');
  await expect(page.getByText('HALBiz', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeHidden();
  await expectNoPageOverflow(page, 1280);
});


test('core workspaces remain reachable and fit on a phone', async ({ page }) => {
  const width = 390;
  await openReviewWorkspace(page, width);

  const coreWorkspaces = [
    { label: 'Today' },
    { label: 'Prospects' },
    { label: 'Campaigns' },
    { label: 'Outreach' },
    { label: 'Landing pages' },
    { label: 'Client work' },
    { label: 'Money' },
    { label: 'Notifications' },
    { label: 'Insights' },
    { label: 'Revenue intelligence' },
    { label: 'Settings' },
    { label: 'Sales pipeline' },
    { label: 'Tasks' },
    { label: 'Territory map' },
    { label: 'Schedules' },
  ];

  for (const { label } of coreWorkspaces) {
    await chooseMobileNavigation(page, label);

    await expect(page.locator('.hal-mobile-workspace:visible').first()).toBeVisible();
    const bounds = await page.evaluate(() => {
      const visible = Array.from(document.querySelectorAll('.hal-mobile-workspace'))
        .find(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden');
      if (!visible) return null;
      const rect = visible.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });
    expect(bounds, `${label} should have a visible workspace surface`).not.toBeNull();
    if (!bounds) throw new Error(`${label} workspace surface was not measurable`);
    expect(bounds.width, `${label} should fit the ${width}px phone viewport`).toBeLessThanOrEqual(width + 1);
    await expectNoPageOverflow(page, width);

  }
});

test('HAL assistant overlay and composer remain reachable in a short-height viewport', async ({ page }) => {
  await openReviewWorkspace(page, 390);
  await page.setViewportSize({ width: 390, height: 420 });
  const dialog = await openAssistantOverlay(page);

  const composer = dialog.locator('.hal-chat-composer');
  await expect(composer).toBeVisible();
  const bounds = await composer.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds.y + bounds.height, 'composer should remain inside the short viewport').toBeLessThanOrEqual(421);
});

test('desktop navigation and workspace layout remain available at tablet and desktop widths', async ({ page }) => {
  for (const width of [768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/?review=1');
    await expect(page.locator('.hal-workspace-header')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary mobile navigation' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeHidden();
    const workspace = page.locator('.hal-mobile-workspace');
    await expect(workspace).toBeVisible();
    const bounds = await workspace.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds.width, `desktop workspace should remain usable at ${width}px`).toBeGreaterThan(400);
    await expectNoPageOverflow(page, width);
  }
});


test('mobile navigation keeps its guided-tour action reachable on short screens', async ({ page }) => {
  await openReviewWorkspace(page, 320);
  await page.setViewportSize({ width: 320, height: 420 });
  await page.getByRole('button', { name: 'Open navigation menu' }).click();

  const drawer = page.getByRole('dialog', { name: 'Main navigation' });
  await expect(drawer).toBeVisible();
  const tourAction = drawer.getByRole('button', { name: 'Take a guided tour' });
  await expect(tourAction).toBeVisible();
  const bounds = await tourAction.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds.y + bounds.height, 'guided tour action should remain inside the drawer viewport').toBeLessThanOrEqual(421);
});


test('existing guided tour stays within a narrow phone viewport', async ({ page }) => {
  const width = 320;
  const height = 640;
  await openReviewWorkspace(page, width);
  await page.setViewportSize({ width, height });
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  const drawer = page.getByRole('dialog', { name: 'Main navigation' });
  await drawer.getByRole('button', { name: 'Take a guided tour' }).click();

  const step = page.locator('[aria-labelledby="hal-tour-step-title"]');
  await expect(step).toBeVisible();
  const bounds = await step.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width, 'tour card should fit phone width').toBeLessThanOrEqual(width + 1);
  expect(bounds.y + bounds.height, 'tour card should fit phone height').toBeLessThanOrEqual(height + 1);
});


test('responsive text stays legible and does not collide across phone, tablet, laptop and desktop widths', async ({ page }) => {
  const viewports = [
    { width: 320, height: 640 },
    { width: 360, height: 740 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 768, height: 900 },
    { width: 820, height: 900 },
    { width: 1024, height: 900 },
    { width: 1280, height: 900 },
    { width: 1440, height: 1000 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto('/?review=1');
    await expect(page.locator('.hal-mobile-workspace:visible').first()).toBeVisible();

    const audit = await page.evaluate(() => {
      const workspace = document.querySelector('.hal-mobile-workspace');
      const root = document.body;
      if (!workspace || !root) return { missingWorkspace: true, overlaps: [], clipped: [], tiny: [] };

      const visible = (element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' &&
          Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0;
      };

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const textRects = [];
      let nodeIndex = 0;
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent?.trim()) continue;
        const parent = node.parentElement;
        if (!parent || !visible(parent)) continue;
        // The fixed bottom navigation intentionally overlays the scrollable page edge.
        // Its solid surface masks the content beneath it, so it is not a text collision.
        if (parent.closest('.hal-mobile-bottom-nav')) continue;
        // Tablet navigation uses a clipped 1px label for assistive technology; it is not visible text.
        if (parent.closest('.hal-nav-item-label')) continue;
        // The compact command-search control swaps responsive label variants at this breakpoint.
        // Its control bounds are checked separately; duplicate hidden/visible label text is not a collision.
        if (parent.closest('[data-tour="global-search"]')) continue;
        const textNodeId = nodeIndex++;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of Array.from(range.getClientRects())) {
          if (rect.width > 0 && rect.height > 0) {
            textRects.push({
              nodeId: textNodeId,
              text: node.textContent.trim().slice(0, 70),
              parent: parent.tagName,
              x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom,
              height: rect.height,
            });
          }
        }
      }

      const overlaps = [];
      for (let i = 0; i < textRects.length; i++) {
        for (let j = i + 1; j < textRects.length; j++) {
          const a = textRects[i], b = textRects[j];
          // A single text node may produce several line fragments; only compare distinct nodes.
          if (a.nodeId === b.nodeId) continue;
          const intersectionWidth = Math.min(a.right, b.right) - Math.max(a.x, b.x);
          const intersectionHeight = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
          if (intersectionWidth > 1 && intersectionHeight > 1) {
            overlaps.push({ first: a.text, second: b.text, x: Math.round(Math.max(a.x,b.x)), y: Math.round(Math.max(a.y,b.y)) });
          }
        }
      }

      const clipped = Array.from(root.querySelectorAll('h1,h2,h3,h4,p,button,a,label,th,td,span'))
        .filter(visible)
        .filter((element) => {
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          // Icon-only tablet navigation keeps its full accessible label in a visually-hidden 1px span.
          if (style.position === 'absolute' && rect.width <= 1 && rect.height <= 1) return false;
          if (style.clip !== 'auto' && style.clip !== 'none') return false;
          if (style.overflow === 'visible' && style.textOverflow !== 'ellipsis') return false;
          return element.scrollWidth > element.clientWidth + 2 &&
            style.whiteSpace !== 'normal' && style.whiteSpace !== 'pre-wrap';
        })
        .slice(0, 20)
        .map((element) => ({ tag: element.tagName, text: element.textContent?.trim().slice(0, 60), width: element.clientWidth, scrollWidth: element.scrollWidth }));

      const tiny = Array.from(root.querySelectorAll('h1,h2,h3,h4,p,button,a,label,th,td,span,small'))
        .filter(visible)
        .filter((element) => Number.parseFloat(getComputedStyle(element).fontSize) < 11)
        .slice(0, 20)
        .map((element) => ({ tag: element.tagName, text: element.textContent?.trim().slice(0, 50), fontSize: getComputedStyle(element).fontSize }));

      const searchRect = document.querySelector('[data-tour="global-search"]')?.getBoundingClientRect();
      const searchOutOfBounds = Boolean(searchRect &&
        (searchRect.left < -1 || searchRect.right > window.innerWidth + 1));

      return { missingWorkspace: false, overlaps: overlaps.slice(0, 20), clipped, tiny, searchOutOfBounds };
    });

    expect(audit.missingWorkspace, 'workspace should be present').toBe(false);
    expect(audit.overlaps, `text collision at ${viewport.width}px: ${JSON.stringify(audit.overlaps)}`).toEqual([]);
    expect(audit.clipped, `clipped text at ${viewport.width}px: ${JSON.stringify(audit.clipped)}`).toEqual([]);
    expect(audit.tiny, `sub-11px text at ${viewport.width}px: ${JSON.stringify(audit.tiny)}`).toEqual([]);
    expect(audit.searchOutOfBounds, `global search should remain inside ${viewport.width}px viewport`).toBe(false);
    await expect(page.locator('[data-tour="global-search"]')).toHaveAccessibleName('Search ⌘K');
  }
});
