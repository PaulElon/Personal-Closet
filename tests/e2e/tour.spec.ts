import { expect, test } from '@playwright/test';
import { loadSamples, onboard, shot, tab, trackErrors } from './helpers';

// Walks every screen with sample data and saves screenshots to test-results/shots for visual review.
// Also a smoke test: every screen renders with zero console errors.

test('visual tour of every screen', async ({ page }, info) => {
  const errors = trackErrors(page);
  const p = info.project.name;
  await page.goto('./');
  await shot(page, '00-onboarding', p);
  await onboard(page);
  await shot(page, '01-today-empty', p);
  await loadSamples(page);
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 8000 });
  await shot(page, '02-closet', p);

  await page.getByRole('button', { name: /Navy polo/ }).click();
  await expect(page.getByLabel('Name')).toHaveValue('Navy polo');
  await shot(page, '03-item', p);
  await page.getByRole('button', { name: 'Back' }).click();

  await tab(page, 'Dress');
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
  await shot(page, '04-dress', p);
  await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
  await page.waitForTimeout(600);
  await shot(page, '05-dress-shuffled', p);
  await page.getByRole('button', { name: 'Flat lay', exact: true }).click();
  await shot(page, '06-dress-flat', p);

  await tab(page, 'Outfits');
  await shot(page, '07-outfits', p);
  await page.getByRole('button', { name: 'Swipe' }).click();
  await expect(page.getByTestId('lookbook-deck')).toBeVisible();
  await shot(page, '08-lookbook', p);
  await page.getByRole('button', { name: 'Close' }).click();

  await tab(page, 'People');
  await shot(page, '09-people', p);
  await page.getByRole('button', { name: /Paul/ }).first().click();
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
  await shot(page, '10-person', p);

  await page.goto('./#/settings');
  await shot(page, '11-settings', p);
  await page.goto('./#/guide');
  await shot(page, '12-guide', p);
  await page.goto('./#/');
  await shot(page, '13-today', p);

  expect(errors).toEqual([]);
});
