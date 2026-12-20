import { expect, test } from '@playwright/test';
import { loadSamples, onboard, tab, trackErrors } from './helpers';

// Regression tests for the accessibility and iOS findings in docs/review/2026-12-20-review.md.

test('typing in a sheet keeps focus, Tab stays inside it, Escape returns focus (C3, H6)', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page, ['Paul']);
  await tab(page, 'People');
  await page.getByRole('button', { name: 'Add a person' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a person' });
  await dialog.getByLabel('Name').click();
  await page.keyboard.type('Maya', { delay: 40 });
  await expect(dialog.getByLabel('Name')).toHaveValue('Maya');
  await expect(dialog.getByLabel('Name')).toBeFocused();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add a person' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('changing screens moves focus to the new screen title (H6)', async ({ page }) => {
  await onboard(page, ['Paul']);
  await tab(page, 'Closet');
  await expect(page.getByRole('heading', { level: 1, name: 'Closet' })).toBeFocused();
  await tab(page, 'People');
  await page.getByRole('button', { name: /Paul/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Paul' })).toBeFocused();
});

test('form controls are at least 16px on touch screens so iOS does not zoom (H2)', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'iOS zoom only applies to touch devices');
  await onboard(page, ['Paul']);
  await loadSamples(page);
  await expect(page.getByRole('combobox')).toBeVisible();
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll('select, input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=color]), textarea')].map(
      (el) => parseFloat(getComputedStyle(el).fontSize)
    )
  );
  expect(sizes.length).toBeGreaterThan(0);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`toast actions and danger buttons meet 4.5:1 contrast in ${scheme} mode (H3)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./');
    const ratios = await page.evaluate(() => {
      const v = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
      const lum = (raw: string) => {
        // The CSS minifier shortens #ffffff to #fff.
        const hex = raw.length === 4 ? `#${[...raw.slice(1)].map((ch) => ch + ch).join('')}` : raw;
        const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
        return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
      };
      const ratio = (a: string, b: string) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
        return (x! + 0.05) / (y! + 0.05);
      };
      // Toasts invert the theme: ink background, plaster text.
      return { toastAction: ratio(v('--color-toast-action'), v('--color-ink')), danger: ratio(v('--color-on-danger'), v('--color-danger')) };
    });
    expect(ratios.toastAction).toBeGreaterThanOrEqual(4.5);
    expect(ratios.danger).toBeGreaterThanOrEqual(4.5);
  });
}

test('Today rolls over at midnight while the app stays open (H5)', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone', 'Date logic runs once');
  await page.clock.install({ time: new Date(2026, 11, 20, 23, 59, 0) });
  await onboard(page, ['Paul']);
  const day = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  await expect(page.getByText(day(new Date(2026, 11, 20)), { exact: false }).first()).toBeVisible();
  await page.clock.runFor('02:00');
  await expect(page.getByText(day(new Date(2026, 11, 21)), { exact: false }).first()).toBeVisible();
});

test('rails are one Tab stop each and arrow keys choose the next piece (L8)', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page, ['Paul']);
  await loadSamples(page);
  await tab(page, 'Dress');
  const tops = page.getByRole('listbox', { name: 'Tops choices' });
  const options = tops.getByRole('option');
  await options.first().focus();
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(options.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(options.nth(2)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  // Tab leaves the rail instead of visiting every card.
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('[role="listbox"]')?.getAttribute('aria-label') ?? null)).not.toBe('Tops choices');
  expect(errors).toEqual([]);
});
