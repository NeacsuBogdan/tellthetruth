import { expect, test } from '@playwright/test';
import { logout } from './helpers/auth';

test('auth flow: register -> logout -> login -> logout', async ({ page }) => {
  const suffix = Date.now();
  const email = `stage11-user-${suffix}@example.com`;
  const password = 'Stage11Pass1234';

  await page.goto('/auth/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();

  await logout(page);

  await page.goto('/auth/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
  await logout(page);
});
