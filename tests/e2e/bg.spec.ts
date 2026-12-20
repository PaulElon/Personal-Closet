import { expect, test } from '@playwright/test';
import { fixture, onboard, tab, trackErrors } from './helpers';

// Downloads the real background-removal model (~40 MB) from IMG.LY's CDN, so it only runs where the
// network allows it (CI sets BG_E2E=1) and only once (desktop Chromium).
test('remove the background from a photo on-device', async ({ page }, info) => {
  test.skip(!process.env.BG_E2E || info.project.name !== 'desktop', 'Needs network access to the model CDN (CI only)');
  test.setTimeout(240_000);
  const errors = trackErrors(page);
  await onboard(page, ['Paul']);
  await tab(page, 'Closet');
  await page.getByRole('button', { name: 'Add items' }).click();
  await page.getByTestId('add-photos-input').setInputFiles([fixture('photo-red-hoodie.jpg')]);
  await page.getByRole('button', { name: /^Category:/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hoodie', exact: true }).click();
  await page.getByRole('button', { name: 'Remove background' }).click();
  await expect(page.getByRole('button', { name: 'Use original photo' })).toBeVisible({ timeout: 200_000 });

  // The preview is now a cut-out: its corners are transparent.
  const corner = await page.locator('.tile-img img').first().evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(1, 1, 1, 1).data[3];
  });
  expect(corner).toBe(0);
  await expect(page.getByLabel('Name')).toHaveValue(/red hoodie/i);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Closet items' }).locator('img.img-contain')).toHaveCount(1);
  expect(errors).toEqual([]);
});
