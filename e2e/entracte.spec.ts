import { expect, test } from '@playwright/test';

test('Entracte : grille et interaction clavier', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Entracte/ }).click();

  const cells = page.locator('.entracte-cell');
  await expect(cells).toHaveCount(36);

  // Première case modifiable (non indice).
  const free = page.locator('.entracte-cell[data-fixed="false"]').first();
  await free.focus();
  await expect(free).toBeFocused();
  await expect(free).toHaveText('');
  await page.keyboard.press('Space');
  await expect(free).toHaveText('☀');
  await page.keyboard.press('Enter');
  await expect(free).toHaveText('☾');
  await page.keyboard.press('Space');
  await expect(free).toHaveText('');

  // Flèche droite déplace le focus.
  await page.keyboard.press('ArrowRight');
  await expect(free).not.toBeFocused();
  await expect(cells.first()).toHaveAttribute('aria-label', /Ligne 1, colonne 1/);
});
