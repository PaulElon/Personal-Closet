import { expect, test, type Page } from '@playwright/test';
import { loadSamples, onboard, tab, trackErrors } from './helpers';

async function pick(page: Page, rail: string, item: string) {
  const list = page.getByRole('listbox', { name: `${rail} choices` });
  await list.getByRole('option', { name: item, exact: true }).click();
  await expect(list.getByRole('option', { name: item, exact: true })).toHaveAttribute('aria-selected', 'true');
}

test('build an outfit on the rails, save it, swipe to it and wear it today', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page);
  await loadSamples(page);
  await tab(page, 'Dress');
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });

  await pick(page, 'Tops', 'White tee');
  await pick(page, 'Pants, shorts & skirts', 'Dark denim');
  await pick(page, 'Shoes', 'White sneakers');
  // After the rails finish their snap animation the selection must still be what was tapped.
  await page.waitForTimeout(900);
  await expect(page.getByRole('listbox', { name: 'Tops choices' }).getByRole('option', { name: 'White tee', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('listbox', { name: 'Shoes choices' }).getByRole('option', { name: 'White sneakers', exact: true })).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('button', { name: 'Save outfit' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Name').fill('Test look');
  await sheet.getByRole('button', { name: 'Favorite' }).click();
  await sheet.getByRole('button', { name: 'Save outfit' }).click();
  await expect(page.getByText('Outfit saved.')).toBeVisible();

  await tab(page, 'Outfits');
  await expect(page.getByRole('button', { name: /Test look/ }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Swipe' }).click();
  const deck = page.getByTestId('lookbook-deck');
  await expect(deck).toBeVisible();
  const first = deck.getByRole('article').first();
  await expect(first.getByRole('heading', { name: 'Test look' })).toBeVisible();
  await first.getByRole('button', { name: 'Wear today' }).click();
  await expect(page.getByText('Test look: logged for today.')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  await tab(page, 'Today');
  await expect(page.getByRole('heading', { name: 'Test look' })).toBeVisible();
  await expect(page.getByText('Paul is wearing this today.')).toBeVisible();

  expect(errors).toEqual([]);
});

test('shuffle builds a wearable outfit and a dress replaces top and bottom', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page);
  await loadSamples(page);
  await tab(page, 'Dress');
  await expect(page.locator('[data-stage-state="ready"]')).toBeVisible({ timeout: 30_000 });

  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
    await page.waitForTimeout(400);
    expect(Number(await page.getByTestId('selected-count').textContent())).toBeGreaterThanOrEqual(3);
  }

  // Lock the top: it survives a shuffle.
  await pick(page, 'Tops', 'Light blue oxford');
  await page.getByRole('button', { name: 'Lock Tops while shuffling' }).click();
  await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
  await page.waitForTimeout(900);
  await expect(page.getByRole('listbox', { name: 'Tops choices' }).getByRole('option', { name: 'Light blue oxford', exact: true })).toHaveAttribute('aria-selected', 'true');

  // Maya: picking a dress clears top and bottom.
  await page.getByRole('radio', { name: 'Maya' }).click();
  await pick(page, 'Tops', 'Black tee');
  await pick(page, 'Dresses & jumpsuits', 'Navy wrap dress');
  await expect(page.getByRole('listbox', { name: 'Tops choices' }).getByRole('option', { name: 'None' })).toHaveAttribute('aria-selected', 'true');

  // Flat lay shows the pieces.
  await page.getByRole('button', { name: 'Flat lay', exact: true }).click();
  await expect(page.getByRole('img', { name: /Navy wrap dress/ })).toBeVisible();

  expect(errors).toEqual([]);
});

test('swiping a rail selects whatever stops in the middle', async ({ page }) => {
  const errors = trackErrors(page);
  await onboard(page);
  await loadSamples(page);
  await tab(page, 'Dress');
  const shoes = page.getByRole('listbox', { name: 'Shoes choices' });
  await expect(shoes.getByRole('option', { name: 'None' })).toHaveAttribute('aria-selected', 'true');
  // Simulate a finger swipe: touch, then scroll by two cards.
  await shoes.evaluate((el) => {
    el.dispatchEvent(new Event('touchstart'));
    const card = el.children[1] as HTMLElement;
    el.scrollBy({ left: (card.offsetWidth + 10) * 2, behavior: 'instant' as ScrollBehavior });
  });
  await expect(shoes.getByRole('option', { name: 'None' })).toHaveAttribute('aria-selected', 'false');
  await expect(shoes.locator('[aria-selected="true"]')).toHaveCount(1);
  await expect(shoes.locator('[aria-selected="true"]')).toHaveAttribute('aria-label', /sneakers|boots/i);
  expect(errors).toEqual([]);
});
