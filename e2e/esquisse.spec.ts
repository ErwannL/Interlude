import { expect, test } from '@playwright/test';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { generate, solveOne } from '../src/games/esquisse/logic';
import { login } from './orqea-login';

test('Esquisse : grille, indices, clavier, puis résolution', async ({ page }) => {
  const puzzle = generate(createRng(dailySeed('esquisse', dayKey())));
  const image = solveOne(puzzle);
  expect(image).not.toBeNull();
  const n = puzzle.size;

  await login(page);
  await page.getByRole('button', { name: /Esquisse/ }).click();
  const cells = page.locator('.esquisse-cell');
  await expect(cells).toHaveCount(n * n);
  await expect(page.locator('.esquisse-clue-row')).toHaveCount(n);
  await expect(page.locator('.esquisse-clue-col')).toHaveCount(n);

  // Clavier : flèches, Espace puis Entrée cyclent vide -> noire -> croix -> vide.
  await cells.first().focus();
  await page.keyboard.press('Space');
  await expect(cells.first()).toHaveAttribute('data-mark', '1');
  await page.keyboard.press('Enter');
  await expect(cells.first()).toHaveAttribute('data-mark', '2');
  await page.keyboard.press('Space');
  await expect(cells.first()).toHaveAttribute('data-mark', '0');
  await page.keyboard.press('ArrowRight');
  await expect(cells.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(cells.nth(n + 1)).toBeFocused();

  // Résolution : on noircit chaque case de l'image (le chrono serveur n'est pas en jeu ici).
  for (let i = 0; i < n * n; i++) if (image![i] === 1) await cells.nth(i).click();
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});
