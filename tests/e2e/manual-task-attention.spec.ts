import { test, expect } from '@playwright/test';

// An unauthenticated visit to / redirects to /welcome, whose h1 is the landing
// headline. The ToWin wordmark is a link in the nav, not the page heading.
test('homepage shows the landing headline', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('unauthenticated visitor sees sign-in link', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});