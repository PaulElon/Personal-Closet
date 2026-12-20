import { expect, test } from '@playwright/test';

test('installable: manifest, icons and Apple meta tags are valid', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ name: 'Personal Closet', short_name: 'Closet', display: 'standalone' });
  for (const icon of manifest.icons as { src: string; sizes: string }[]) {
    const res = await request.get(icon.src);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  }
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect((await request.get(touch!)).status()).toBe(200);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);

  // iOS launch screens: one per current iPhone/iPad size, each a real PNG of the stated pixel size.
  const splashes = await page.locator('link[rel="apple-touch-startup-image"]').evaluateAll((ls) =>
    ls.map((l) => ({ href: l.getAttribute('href')!, media: l.getAttribute('media')! }))
  );
  expect(splashes.length).toBeGreaterThanOrEqual(20);
  for (const s of splashes) {
    const res = await request.get(s.href);
    expect(res.status(), s.href).toBe(200);
    const png = await res.body();
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    const m = s.media.match(/device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\) and \(orientation: (\w+)/)!;
    const [dw, dh, dpr] = [Number(m[1]), Number(m[2]), Number(m[3])];
    expect(m[4] === 'portrait' ? [w, h] : [h, w], s.href).toEqual([dw * dpr, dh * dpr]);
  }
});

test('opens offline after the first visit', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'Service worker offline check runs once, on desktop Chromium');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start our closet' })).toBeVisible();
  await context.setOffline(false);
});

test('first launch offline right after install works, including the 3D stage', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'Service worker offline check runs once, on desktop Chromium');
  const failed: string[] = [];
  page.on('requestfailed', (r) => failed.push(r.url()));
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The page is not controlled yet: this is the first offline launch after installing (or after an update).
  await context.setOffline(true);
  await page.reload();
  await page.getByLabel('Your name').fill('Paul');
  await page.getByRole('button', { name: 'Start our closet' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'People' }).click();
  await page.getByRole('button', { name: /Paul/ }).click();
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });
  await context.setOffline(false);
  expect(failed).toEqual([]);
});

test('a malformed link does not crash the app (L4)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.getByLabel('Your name').fill('Paul');
  await page.getByRole('button', { name: 'Start our closet' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await page.goto('./#/item/%E0%A4%A');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Settings checks for updates on demand (M10)', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Service worker check runs once, on desktop Chromium');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.getByLabel('Your name').fill('Paul');
  await page.getByRole('button', { name: 'Start our closet' }).click();
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await expect(page.getByText('This is the latest version.', { exact: false })).toBeVisible();
});
