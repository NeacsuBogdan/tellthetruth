import { expect, test } from '@playwright/test';
import { login } from './helpers/auth';

test.use({
  geolocation: {
    latitude: 40.744116,
    longitude: -73.993221,
  },
  permissions: ['geolocation'],
});

test('public flow: list -> details -> verify -> review submit', async ({ page }) => {
  await login(page, 'user01@tellthetruth.demo', 'DemoPass1234!');

  await page.goto('/locations');
  await page.getByPlaceholder('Search by name, address, or tag').fill('Central Brew NYC');
  await page.waitForTimeout(400);

  await expect(page.getByRole('heading', { name: 'Central Brew NYC' })).toBeVisible();
  await page.getByRole('link', { name: 'Open details' }).first().click();

  await expect(page).toHaveURL(/\/locations\/central-brew-nyc$/);
  await page.getByRole('link', { name: 'Start verification flow' }).click();
  await expect(page).toHaveURL(/\/locations\/central-brew-nyc\/verify$/);

  await page.getByRole('button', { name: 'Use GPS' }).click();
  await expect(page.getByPlaceholder('Latitude')).not.toHaveValue('');
  await expect(page.getByPlaceholder('Longitude')).not.toHaveValue('');
  await page.getByRole('button', { name: 'Get review permit' }).click();

  await expect(page).toHaveURL(/\/locations\/central-brew-nyc$/);

  const reviewComment =
    'Playwright stage eleven verified review confirms friendly service, clean tables, great espresso quality, and clear wait times during this documented location visit.';

  await page.getByLabel('Comment').fill(reviewComment);
  await page.getByRole('button', { name: 'Submit verified review' }).click();

  await expect(page.getByText('Playwright stage eleven verified review', { exact: false })).toBeVisible();
});
