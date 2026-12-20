import { expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
export const fixture = (name: string) => join(FIXTURES, name);

/** Fresh browser context = empty IndexedDB, so every test starts at onboarding. */
export async function onboard(page: Page, names: [string, string?] = ['Paul', 'Maya']): Promise<void> {
  await page.goto('./');
  await page.getByLabel('Your name').fill(names[0]);
  if (names[1]) await page.getByLabel('Partner’s name (optional)').fill(names[1]);
  await page.getByRole('button', { name: 'Start our closet' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
}

export async function tab(page: Page, name: 'Today' | 'Closet' | 'Dress' | 'Outfits' | 'People'): Promise<void> {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name }).click();
}

export async function loadSamples(page: Page): Promise<void> {
  await tab(page, 'Closet');
  await page.getByRole('button', { name: 'Try with sample items' }).click();
  await expect(page.getByText(/Added \d+ sample items/)).toBeVisible();
}

/** Collects console errors and page crashes so every test also asserts "no errors". */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // Headless Chrome without a GPU logs WebGL performance notices as errors; they are not app errors.
    if (/GPU stall|WebGL: |GL_CLOSE_PATH|Automatic fallback to software WebGL/i.test(t)) return;
    errors.push(`console: ${t}`);
  });
  return errors;
}

export async function shot(page: Page, name: string, project: string): Promise<void> {
  await page.screenshot({ path: `test-results/shots/${project}-${name}.png`, fullPage: false });
}
