import { expect, test, type Page } from '@playwright/test';
import { fixture, onboard, tab, trackErrors } from './helpers';

/** Fraction of non-transparent pixels in the person's poster image on the People list. */
async function posterCoverage(page: Page): Promise<number> {
  await tab(page, 'People');
  const poster = page.locator('.list-row img').first();
  await expect(poster).toBeVisible();
  return poster.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    let filled = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 20) filled++;
    return filled / (data.length / 4);
  });
}

test('upload a GLB scan: it renders, gets a poster, and survives a reload', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page, ['Paul']);
  await tab(page, 'People');
  await page.getByRole('button', { name: /Paul/ }).click();
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });

  // A file that isn't 3D is rejected with an explanation.
  await page.getByTestId('model-input').setInputFiles(fixture('not-a-model.txt'));
  await expect(page.getByRole('alert')).toContainText('isn’t a 3D file');

  await page.getByTestId('model-input').setInputFiles(fixture('mannequin.glb'));
  await expect(page.getByText('Paul’s 3D model is ready.')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/GLB mesh/).first()).toBeVisible();
  await expect(page.getByText(/[\d,]+ triangles/)).toBeVisible();

  // The poster (a real render of the model) is non-empty.
  expect(await posterCoverage(page)).toBeGreaterThan(0.02);

  await page.reload();
  await page.getByRole('button', { name: /Paul/ }).click();
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/GLB mesh/).first()).toBeVisible();

  // Switch back to the mannequin.
  await page.getByRole('button', { name: 'Use mannequin' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove 3D model' }).click();
  await expect(page.getByText('Showing the mannequin until you add a 3D scan.')).toBeVisible();

  expect(errors).toEqual([]);
});

for (const [file, label] of [
  ['figure.usdz', /USDZ mesh/],
  ['figure-splat.ply', /Gaussian splat \(PLY\)/],
  // Exported in centimeters: must be shown at 1.75 m, not 175 m (review M16).
  ['figure-cm.obj', /OBJ mesh/]
] as const) {
  test(`opens ${file}`, async ({ page }) => {
    const errors = trackErrors(page);
    await onboard(page, ['Paul']);
    await tab(page, 'People');
    await page.getByRole('button', { name: /Paul/ }).click();
    await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('model-input').setInputFiles(fixture(file));
    await expect(page.getByText('Paul’s 3D model is ready.')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(label).first()).toBeVisible();
    await expect(page.locator('[data-stage-state="ready"]')).toBeVisible();
    await page.locator('[data-stage-state]').screenshot({ path: `test-results/shots/${test.info().project.name}-model-${file}.png` });
    if (file === 'figure-cm.obj') await expect(page.getByText(/1\.75 m tall/)).toBeVisible();
    expect(await posterCoverage(page)).toBeGreaterThan(0.01);
    expect(errors).toEqual([]);
  });
}

test('phone scans default to as-scanned lighting and can switch to studio light', async ({ page }) => {
  const errors = trackErrors(page);
  const project = test.info().project.name;
  await onboard(page, ['Paul']);
  await tab(page, 'People');
  await page.getByRole('button', { name: /Paul/ }).click();
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('model-input').setInputFiles(fixture('scan-textured.glb'));
  await expect(page.getByText('Paul’s 3D model is ready.')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/textures up to 512 px/)).toBeVisible();

  const lighting = page.getByRole('group', { name: 'Lighting' });
  await expect(lighting.getByRole('button', { name: 'As scanned' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-stage-state]').screenshot({ path: `test-results/shots/${project}-lighting-scan.png` });

  await lighting.getByRole('button', { name: 'Studio light' }).click();
  await expect(lighting.getByRole('button', { name: 'Studio light' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible();
  await page.locator('[data-stage-state]').screenshot({ path: `test-results/shots/${project}-lighting-studio.png` });

  await page.reload();
  await page.getByRole('button', { name: /Paul/ }).click();
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByRole('group', { name: 'Lighting' }).getByRole('button', { name: 'Studio light' })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('a lost GPU context recovers, and repeated losses pause 3D until Try again', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page, ['Paul']);
  await tab(page, 'People');
  await page.getByRole('button', { name: /Paul/ }).click();
  const stage = page.locator('[data-stage-state]');
  await expect(stage).toHaveAttribute('data-stage-state', 'ready', { timeout: 30_000 });
  const loseContext = () =>
    page.evaluate(() => {
      const canvas = document.querySelector('.mirror canvas') as HTMLCanvasElement;
      const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    });
  for (let i = 0; i < 2; i++) {
    await loseContext();
    await expect(stage).toHaveAttribute('data-stage-state', 'ready', { timeout: 30_000 });
    await expect(page.locator('.mirror canvas')).toHaveCount(1);
  }
  await loseContext();
  await expect(page.getByText('3D paused to save memory.')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(stage).toHaveAttribute('data-stage-state', 'ready', { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('brightness changes the view live and is saved when the slider is released (M5)', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page, ['Paul']);
  await tab(page, 'People');
  await page.getByRole('button', { name: /Paul/ }).click();
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
  const slider = page.getByLabel('Brightness');
  await slider.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('1.2');
  // Saved once the user pauses.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number | undefined>((resolve) => {
            const req = indexedDB.open('personal-closet');
            req.onsuccess = () => {
              const all = req.result.transaction('people').objectStore('people').getAll();
              all.onsuccess = () => resolve((all.result as { viewer: { exposure: number } }[])[0]?.viewer.exposure);
            };
          })
      )
    )
    .toBe(1.2);
  await page.reload();
  await page.getByRole('button', { name: /Paul/ }).click();
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel('Brightness')).toHaveValue('1.2');
  expect(errors).toEqual([]);
});
