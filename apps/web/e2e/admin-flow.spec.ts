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
