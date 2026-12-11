import { test, expect } from '@playwright/test';

test('contextual workspace hand-off starts a fresh HAL conversation', async ({ page }) => {
  const createdConversations = [];
  const sentMessages = [];
  const existingConversation = {
    id: 'existing-private-thread',
    projectId: null,
    title: 'Existing unrelated chat',
    archivedAt: null,
    updatedAt: '2026-12-11T08:00:00.000Z'
  };

  await page.addInitScript(() => {
    localStorage.setItem('halbiz_auth_token', 'hal-context-e2e-token');
    localStorage.setItem('halbiz_auth_contractor', JSON.stringify({
      id: 'hal-context-e2e-workspace',
      email: 'hal-context-e2e@example.test',
      name: 'HAL Context E2E',
      role: 'user'
    }));
  });

  await page.route('**/api/auth/me', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ contractor: {
      id: 'hal-context-e2e-workspace',
      email: 'hal-context-e2e@example.test',
      name: 'HAL Context E2E',
      role: 'user'
    } })
  }));

  await page.route('**/api/intelligence/chat/projects', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );

  await page.route('**/api/intelligence/chat/conversations', async route => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      createdConversations.push(body);
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'contextual-review-thread',
          projectId: null,
          title: body.title,
          archivedAt: null,
          updatedAt: '2026-12-11T08:01:00.000Z'
        })
      });
      return;
    }

    const rows = [
      existingConversation,
      ...(createdConversations.length ? [{
        id: 'contextual-review-thread',
        projectId: null,
        title: createdConversations[0].title,
        archivedAt: null,
        updatedAt: '2026-12-11T08:01:00.000Z'
      }] : [])
    ];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
  });

  await page.route('**/api/intelligence/chat/history**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );

  await page.route('**/api/intelligence/chat', async route => {
    sentMessages.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
  });

  // This test verifies the contextual assistant contract, not mobile navigation.
  // Wait for the authenticated workspace shell without assuming a device-specific control.
  await page.goto('/');
  await expect(page.locator('.hal-workspace-header')).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('hal:open-assistant', {
      detail: {
        title: 'Campaign portfolio review',
        source: 'campaigns',
        contextual: true,
        prompt: 'Review the recorded campaign portfolio. Analysis only; do not launch or change a campaign.'
      }
    }));
  });

  const dialog = page.getByRole('dialog', { name: 'HAL assistant' });
  await expect(dialog).toBeVisible();

  await expect.poll(() => createdConversations.length).toBe(1);
  await expect.poll(() => sentMessages.length).toBe(1);

  expect(createdConversations[0]).toMatchObject({
    title: 'Campaign portfolio review',
    projectId: null
  });
  expect(sentMessages[0]).toMatchObject({
    conversationId: 'contextual-review-thread',
    message: 'Review the recorded campaign portfolio. Analysis only; do not launch or change a campaign.'
  });
  expect(sentMessages[0].conversationId).not.toBe(existingConversation.id);
});
