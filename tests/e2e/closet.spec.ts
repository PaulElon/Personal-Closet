import { expect, test } from '@playwright/test';
import { fixture, loadSamples, onboard, tab, trackErrors } from './helpers';

test('onboarding creates both people and persists across reloads', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page, ['Paul', 'Maya']);
  await expect(page.getByRole('heading', { name: 'What are you wearing, Paul?' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await tab(page, 'People');
  await expect(page.getByRole('button', { name: /Paul/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Maya/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('add photos in one batch, edit, favorite and delete items', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page, ['Paul']);
  await tab(page, 'Closet');
  await page.getByRole('button', { name: 'Add items' }).click();
  await page.getByTestId('add-photos-input').setInputFiles([
    fixture('photo-navy-tshirt.jpg'),
    fixture('photo-blue-jeans.jpg'),
    fixture('photo-white-sneakers.jpg')
  ]);

  // 1: T-shirt is the default category; name is suggested from the detected color.
  await expect(page.getByRole('heading', { name: 'Item 1 of 3' })).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue(/t-shirt$/i);
  await page.getByRole('button', { name: 'Save and next' }).click();

  // 2: change category to Jeans; the suggested name follows.
  await expect(page.getByRole('heading', { name: 'Item 2 of 3' })).toBeVisible();
  await page.getByRole('button', { name: /^Category:/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Jeans', exact: true }).click();
  await expect(page.getByLabel('Name')).toHaveValue(/jeans$/i);
  await page.getByRole('button', { name: 'Save and next' }).click();

  // 3: sneakers, typed name wins over the suggestion.
  await expect(page.getByRole('heading', { name: 'Item 3 of 3' })).toBeVisible();
  await page.getByRole('button', { name: /^Category:/ }).click();
  await page.getByRole('dialog').getByPlaceholder(/Search/).fill('train');
  await page.getByRole('dialog').getByRole('button', { name: 'Sneakers', exact: true }).click();
  await page.getByLabel('Name').fill('Everyday sneakers');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(page.getByText('Added 3 items to the closet.')).toBeVisible();
  const grid = page.getByRole('list', { name: 'Closet items' });
  await expect(grid.getByRole('listitem')).toHaveCount(3);
  await expect(grid.getByRole('button', { name: /Everyday sneakers/ })).toBeVisible();
  // Real photos are shown, not placeholder drawings.
  await expect(grid.locator('img')).toHaveCount(3);

  // Edit: favorite the jeans.
  await grid.getByRole('button', { name: /jeans/i }).click();
  await page.getByRole('button', { name: 'Favorite' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await expect(grid.getByText('Favorite', { exact: true })).toHaveCount(1);

  // Survives a reload.
  await page.reload();
  await expect(page.getByRole('list', { name: 'Closet items' }).getByRole('listitem')).toHaveCount(3);

  // Add without a photo.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: /Add without a photo/ }).click();
  await page.getByRole('button', { name: /^Category:/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hat', exact: true }).click();
  await page.getByLabel('Name').fill('Wool hat');
  await page.getByRole('button', { name: 'Add to closet' }).click();
  await expect(page.getByRole('list', { name: 'Closet items' }).getByRole('listitem')).toHaveCount(4);

  // Search and filter.
  await page.getByPlaceholder('Search by name, type or brand').fill('wool');
  await expect(page.getByRole('list', { name: 'Closet items' }).getByRole('listitem')).toHaveCount(1);
  await page.getByPlaceholder('Search by name, type or brand').fill('');

  // Delete.
  await page.getByRole('button', { name: /Wool hat/ }).click();
  await page.getByRole('button', { name: 'Delete item' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Item deleted.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Closet items' }).getByRole('listitem')).toHaveCount(3);

  expect(errors).toEqual([]);
});

test('transparent photos are stored as WebP even where the canvas cannot write WebP (Safari)', async ({ page }) => {
  const errors = trackErrors(page);
  // Behave like Safari: canvas.toBlob ignores 'image/webp' and returns PNG.
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback, type?: string, q?: number) {
      return orig.call(this, cb, type === 'image/webp' ? 'image/png' : type, q);
    };
  });
  await onboard(page, ['Paul']);
  // A garment already lifted from its background (as the iOS Photos app does): transparent PNG.
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 1200;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#7a1f2b';
    ctx.beginPath();
    ctx.roundRect(150, 120, 600, 960, 80);
    ctx.fill();
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  });
  await tab(page, 'Closet');
  await page.getByRole('button', { name: 'Add items' }).click();
  await page.getByTestId('add-photos-input').setInputFiles([{ name: 'lifted.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }]);
  // One photo opens the single-item screen.
  await expect(page.getByRole('heading', { name: 'New item' })).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue(/burgundy/i);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Added 1 item to the closet.')).toBeVisible();

  const types = await page.evaluate(
    (dbName) =>
      new Promise<string[]>((resolve, reject) => {
        const req = indexedDB.open(dbName);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const all = req.result.transaction('blobs').objectStore('blobs').getAll();
          all.onsuccess = () => resolve((all.result as { type: string }[]).map((b) => b.type));
        };
      }),
    'personal-closet'
  );
  expect(types.length).toBeGreaterThanOrEqual(2);
  expect(types.every((t) => t === 'image/webp')).toBe(true);
  expect(errors).toEqual([]);
});

test('a slow background removal holds Save and never leaks into the next photo', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(() => {
    (window as unknown as { __pcTestRemoveBackground: (b: Blob) => Promise<Blob> }).__pcTestRemoveBackground = async (b: Blob) => {
      await new Promise((r) => setTimeout(r, 2000));
      return b;
    };
  });
  await onboard(page, ['Paul']);
  await tab(page, 'Closet');
  await page.getByRole('button', { name: 'Add items' }).click();
  await page.getByTestId('add-photos-input').setInputFiles([
    fixture('photo-navy-tshirt.jpg'),
    fixture('photo-blue-jeans.jpg'),
    fixture('photo-red-hoodie.jpg')
  ]);

  // 1: Save waits for the cut-out, then saves it.
  await expect(page.getByRole('heading', { name: 'Item 1 of 3' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove background' }).click();
  await expect(page.getByRole('button', { name: 'Removing background…' })).toBeDisabled();
  await page.getByLabel('Name').fill('First item');
  await expect(page.getByRole('button', { name: 'Save and next' })).toBeEnabled({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Use original photo' })).toBeVisible();
  await page.getByRole('button', { name: 'Save and next' }).click();

  // 2: start removal, then skip while it runs. The late result must not land on photo 3.
  await expect(page.getByRole('heading', { name: 'Item 2 of 3' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove background' }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Item 3 of 3' })).toBeVisible();
  const name3 = await page.getByLabel('Name').inputValue();
  expect(name3).not.toBe('First item');
  await page.waitForTimeout(2600);
  await expect(page.getByLabel('Name')).toHaveValue(name3);
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Remove background' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Added 2 items to the closet.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('works where IndexedDB refuses to store files (Safari Private Browsing, WebKit test browsers)', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(() => {
    const refuse = (orig: typeof IDBObjectStore.prototype.put) =>
      function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
        if (value && typeof value === 'object' && (value as { blob?: unknown }).blob instanceof Blob) {
          throw new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError');
        }
        return orig.call(this, value, key);
      };
    IDBObjectStore.prototype.put = refuse(IDBObjectStore.prototype.put);
    IDBObjectStore.prototype.add = refuse(IDBObjectStore.prototype.add);
  });
  await onboard(page, ['Paul']);
  await tab(page, 'Closet');
  await page.getByRole('button', { name: 'Add items' }).click();
  await page.getByTestId('add-photos-input').setInputFiles([fixture('photo-navy-tshirt.jpg'), fixture('photo-red-hoodie.jpg')]);
  await page.getByRole('button', { name: 'Save and next' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Added 2 items to the closet.')).toBeVisible();
  const grid = page.getByRole('list', { name: 'Closet items' });
  await expect(grid.locator('img')).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole('list', { name: 'Closet items' }).locator('img')).toHaveCount(2);
  expect(await grid.locator('img').first().evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('one pick in the color picker adds one color, even though iOS reports every drag step (M4)', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page, ['Paul']);
  await tab(page, 'Closet');
  await page.getByRole('button', { name: 'Add items' }).click();
  await page.getByTestId('add-photos-input').setInputFiles([fixture('photo-navy-tshirt.jpg')]);
  await expect(page.getByRole('heading', { name: 'New item' })).toBeVisible();
  const chips = page.getByRole('button', { name: /^Remove (?!background)/ });
  await expect(chips.first()).toBeVisible();
  const before = await chips.count();
  const firstColor = await chips.first().getAttribute('aria-label');

  // Simulate one open-drag-close of the picker: several input events, then change.
  const pick = (values: string[]) =>
    page.getByLabel('Add a color').evaluate((el: HTMLInputElement, vals: string[]) => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      el.focus();
      for (const v of vals) {
        setValue.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.blur();
    }, values);

  await pick(['#ff0000', '#e08000', '#2050ff']);
  await expect(chips).toHaveCount(before + 1);
  // The detected colors are untouched.
  await expect(chips.first()).toHaveAttribute('aria-label', firstColor!);
  await pick(['#10a040']);
  await expect(chips).toHaveCount(before + 2);
  expect(errors).toEqual([]);
});

test('Back from an item returns to the same place in the closet (M3)', async ({ page }) => {
  await onboard(page, ['Paul']);
  await loadSamples(page);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(150);
  const y = await page.evaluate(() => window.scrollY);
  const grid = page.getByRole('list', { name: 'Closet items' });
  // The last tile is on screen when scrolled to the bottom (clicking an off-screen tile would scroll first).
  await grid.getByRole('button').last().click();
  await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(50);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(grid).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 40);
});
