import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('Pausa : grille visible, pièce posée au clavier', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Pausa/ }).click();
  const cells = page.locator('.pausa-cell');
  await expect(cells).toHaveCount(49);

  await cells.first().focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(cells.nth(8)).toBeFocused();

  await page.keyboard.press('Space'); // croix
  await expect(cells.nth(8)).toHaveAttribute('aria-label', /marque/);
  await page.keyboard.press('Space'); // pièce
  await expect(cells.nth(8)).toHaveAttribute('aria-label', /pause/);
  await expect(cells.nth(8).locator('.glyph')).toHaveText('☕');
  await expect(page.getByRole('status')).toContainText('1 / 7');
});
