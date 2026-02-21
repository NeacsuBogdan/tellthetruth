import { expect, test } from '@playwright/test';
import { login } from './helpers/auth';

test('admin flow: moderation queue hide/unhide review', async ({ page }) => {
  await login(page, 'admin@tellthetruth.demo', 'DemoPass1234!');

  await page.goto('/admin/moderation');
  await expect(page.getByRole('heading', { name: 'Moderation queue' })).toBeVisible();

  const hideReviewButton = page.getByRole('button', { name: 'Hide review' }).first();
  await expect(hideReviewButton).toBeVisible();
  await hideReviewButton.click();

  const unhideReviewButton = page.getByRole('button', { name: 'Unhide review' }).first();
  await expect(unhideReviewButton).toBeVisible();
  await unhideReviewButton.click();

  await expect(page.getByRole('button', { name: 'Hide review' }).first()).toBeVisible();
});

test('admin flow: grant owner role so user can access owner area', async ({ page }) => {
  const targetEmail = 'user10@tellthetruth.demo';

  await login(page, 'admin@tellthetruth.demo', 'DemoPass1234!');
  await page.goto('/admin');

  await expect(page.getByRole('heading', { name: 'User role access' })).toBeVisible();

  const searchInput = page.getByPlaceholder('Search by email');
  await searchInput.fill(targetEmail);
  await page.waitForTimeout(400);

  const targetRow = page.locator('div.rounded-md.border').filter({ hasText: targetEmail }).first();
  await expect(targetRow).toBeVisible();
  await targetRow.getByRole('button', { name: 'Grant owner' }).click();
  await expect(targetRow.getByRole('button', { name: 'Revoke owner' })).toBeVisible();

  await page.getByRole('button', { name: 'Logout' }).click();
  await login(page, targetEmail, 'DemoPass1234!');
  await page.goto('/owner');
  await expect(page.getByText('Owner Area')).toBeVisible();
});
