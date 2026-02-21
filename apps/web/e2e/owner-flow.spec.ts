import path from 'node:path';
import { expect, test } from '@playwright/test';
import { login } from './helpers/auth';

test('owner flow: create location -> upload image -> enable pin -> view analytics', async ({ page }) => {
  await login(page, 'owner.one@tellthetruth.demo', 'DemoPass1234!');

  await page.goto('/owner/locations');

  const createForm = page.locator('form').first();
  const locationName = `Stage11 Owner Location ${Date.now()}`;
  const formInputs = createForm.locator('input');

  await formInputs.nth(0).fill(locationName);
  await formInputs.nth(1).fill('Cafe');
  await formInputs.nth(2).fill('500 Stage Eleven Ave, New York, NY');
  await formInputs.nth(3).fill('coffee, stage11, e2e');
  await formInputs.nth(4).fill('40.745000');
  await formInputs.nth(5).fill('-73.989000');
  await createForm.locator('textarea').fill(
    'Owner flow location created during Playwright stage eleven test execution for portfolio evidence.',
  );
  await createForm.getByRole('button', { name: 'Create location' }).click();

  await expect(page).toHaveURL(/\/owner\/locations\/.+/);

  const uploadPath = path.join(__dirname, 'fixtures', 'demo-upload.png');
  await page.setInputFiles('input[type="file"]', uploadPath);
  await page.getByRole('button', { name: 'Upload image' }).click();

  await expect(page.locator('img[alt="gallery media"]').first()).toBeVisible();

  const pinToggle = page.getByRole('button', { name: /Enable PIN mode|Disable PIN mode/ }).first();
  if ((await pinToggle.innerText()).includes('Enable')) {
    await pinToggle.click();
  }
  await expect(page.getByRole('button', { name: 'Disable PIN mode' })).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Location analytics' })).toBeVisible();
  await expect(page.getByText('Views', { exact: true }).first()).toBeVisible();
});
