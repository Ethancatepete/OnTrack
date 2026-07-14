import { test, expect } from '@playwright/test';

test('homepage shows the ToWin heading', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ToWin' })).toBeVisible();
});

test('unauthenticated visitor sees sign-in link', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});