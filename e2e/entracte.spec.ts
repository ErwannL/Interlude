import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('Entracte : grille et interaction clavier', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Entracte/ }).click();

  const cells = page.locator('.entracte-cell');
  await expect(cells).toHaveCount(36);

  // Première case modifiable (non indice).
  // Case libre qui n'est pas en dernière colonne (dépend du puzzle du jour).
  const idx = await cells.evaluateAll((els) =>
    els.findIndex((el, i) => (el as HTMLElement).dataset.fixed === 'false' && i % 6 !== 5),
  );
  expect(idx).toBeGreaterThanOrEqual(0);
  const free = cells.nth(idx);
  await free.focus();
  await expect(free).toBeFocused();
  await expect(free).toHaveAttribute('data-note', '');
  await page.keyboard.press('Space');
  await expect(free).toHaveAttribute('data-note', 'quarter');
  await page.keyboard.press('Enter');
  await expect(free).toHaveAttribute('data-note', 'eighth');
  await page.keyboard.press('Space');
  await expect(free).toHaveAttribute('data-note', '');

  // Flèche droite déplace le focus.
  await page.keyboard.press('ArrowRight');
  await expect(cells.nth(idx + 1)).toBeFocused();
  await expect(cells.first()).toHaveAttribute('aria-label', /Ligne 1, colonne 1/);
});
