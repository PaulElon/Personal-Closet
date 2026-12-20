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

test('on iPhone the backup opens the share sheet from its own tap, and only a real share counts as backed up (H1)', async ({ page }) => {
  const errors = trackErrors(page);
  // Behave like iOS: files can be shared, but only during a tap's user activation.
  await page.addInitScript(() => {
    const w = window as unknown as { __shares: { name: string; activeTap: boolean }[]; __cancelNext: boolean };
    w.__shares = [];
    w.__cancelNext = true;
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        const activeTap = navigator.userActivation?.isActive ?? false;
        w.__shares.push({ name: data.files?.[0]?.name ?? '', activeTap });
        if (!activeTap) throw new DOMException('Not allowed', 'NotAllowedError');
        if (w.__cancelNext) {
          w.__cancelNext = false;
          throw new DOMException('Share canceled', 'AbortError');
        }
      }
    });
  });
  await onboard(page, ['Paul']);
  await loadSamples(page);
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Make a backup' }).click();
  await expect(page.getByText(/Backup ready:/)).toBeVisible();
  await expect(page.getByText(/Last backup/)).toHaveCount(0);

  // First share is cancelled: nothing is recorded and the backup stays ready.
  await page.getByRole('button', { name: 'Share backup' }).click();
  await expect(page.getByRole('button', { name: 'Share backup' })).toBeVisible();
  await expect(page.getByText(/Last backup/)).toHaveCount(0);

  await page.getByRole('button', { name: 'Share backup' }).click();
  await expect(page.getByText('Backup shared.', { exact: false })).toBeVisible();
  await expect(page.getByText(/Last backup/)).toBeVisible();
  const shares = await page.evaluate(() => (window as unknown as { __shares: { name: string; activeTap: boolean }[] }).__shares);
  expect(shares).toHaveLength(2);
  expect(shares.every((s) => s.activeTap && /^Personal-Closet-backup-\d{4}-\d{2}-\d{2}\.zip$/.test(s.name))).toBe(true);
  expect(errors).toEqual([]);
});
