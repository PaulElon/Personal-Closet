import { expect, test } from '@playwright/test';
import { fixture, onboard, tab, trackErrors } from './helpers';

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
  await expect(grid.getByLabel('Favorite')).toHaveCount(1);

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
