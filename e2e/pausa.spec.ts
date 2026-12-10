import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('Pausa : grille visible, pupitre posé au clavier, sièges verrouillés @multi', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Pausa/ }).click();
  const cells = page.locator('.pausa-cell');
  await expect(cells).toHaveCount(49);

  // Les sièges (cases à chiffre) ne reçoivent jamais de pupitre.
  const seat = cells.locator(':scope.clue').first();
  await expect(seat).toHaveCount(1);
  await seat.click();
  await expect(seat.locator('.glyph')).toHaveText('');
  await expect(page.getByRole('status')).toContainText('0 / 7');

  // Première case libre (le puzzle du jour est inconnu) ; la flèche droite déplace le focus.
  const idx = await cells.evaluateAll((els) => els.findIndex((el) => !el.classList.contains('clue')));
  await cells.nth(idx).focus();
  await page.keyboard.press('ArrowRight');
  await expect(cells.nth(idx + 1)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  const target = cells.nth(idx);
  await target.focus();
  await page.keyboard.press('Space'); // croix
  await expect(target).toHaveAttribute('aria-label', /marque/);
  await page.keyboard.press('Space'); // pupitre
  await expect(target).toHaveAttribute('aria-label', /pupitre/);
  await expect(target.locator('.glyph .pc-stand svg')).toHaveCount(1);
  await expect(page.getByRole('status')).toContainText('1 / 7');
});
