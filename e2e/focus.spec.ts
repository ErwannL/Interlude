import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('Focus : retourner 2 cartes au clavier', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Focus/ }).click();
  const first = page.getByRole('button', { name: /^carte 1,/ });
  await first.focus();
  await expect(first).toHaveAttribute('aria-label', 'carte 1, cachée');
  await page.keyboard.press('Enter');
  await expect(first).not.toHaveAttribute('aria-label', 'carte 1, cachée');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: /^carte 2,/ })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: /^carte 2, (?!cachée)/ })).toBeVisible();
  // Paire ou échec : dans les deux cas le coup est annoncé.
  await expect(page.locator('.focus-live')).not.toBeEmpty();
});
