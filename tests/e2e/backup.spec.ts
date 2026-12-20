import { expect, test } from '@playwright/test';
import { loadSamples, onboard, tab, trackErrors } from './helpers';

test('back up, erase the device, restore, then merge without duplicates', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page);
  await loadSamples(page);
  await expect(page.getByText('36 pieces')).toBeVisible();

  await page.goto('./#/settings');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Make a backup' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^Personal-Closet-backup-\d{4}-\d{2}-\d{2}\.zip$/);
  const file = await download.path();

  await page.getByRole('button', { name: 'Erase this device' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Erase', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start our closet' })).toBeVisible();

  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await tab(page, 'Closet');
  await expect(page.getByText('36 pieces')).toBeVisible();
  await tab(page, 'Outfits');
  await expect(page.getByText('4 saved looks')).toBeVisible();

  // Importing the same backup again (merge) changes nothing.
  await page.goto('./#/settings');
  await page.getByTestId('import-input').setInputFiles(file);
  await page.getByRole('dialog').getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(page.getByTestId('import-result')).toContainText('0 added, 0 updated');
  await tab(page, 'Closet');
  await expect(page.getByText('36 pieces')).toBeVisible();

  expect(errors).toEqual([]);
});
