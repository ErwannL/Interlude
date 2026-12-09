import { expect, test } from '@playwright/test';
import { login } from './orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { edgesOf, generate, solveOne } from '../src/games/passerelles/logic';

const today = () => {
  const puzzle = generate(createRng(dailySeed('passerelles', dayKey())));
  const solution = solveOne(puzzle) as number[];
  expect(solution).not.toBeNull();
  return { puzzle, solution, edges: edgesOf(puzzle) };
};

test('Passerelles : clavier (flèches, Espace, Échap) et rangée de ponts', async ({ page }) => {
  const { puzzle, solution, edges } = today();
  const n = puzzle.size;
  const k = solution.findIndex((w) => w > 0);
  const e = edges[k]!;
  const [a, b] = [puzzle.islands[e.a]!, puzzle.islands[e.b]!];
  const horizontal = Math.floor(a.cell / n) === Math.floor(b.cell / n);
  const dir = horizontal ? 'ArrowRight' : 'ArrowDown';

  await login(page);
  await page.getByRole('button', { name: /Passerelles/ }).click();
  const islands = page.locator('.pass-island');
  await expect(islands).toHaveCount(puzzle.islands.length);
  await expect(page.getByRole('group', { name: /Plan Passerelles/ })).toBeVisible();

  // Sans sélection, la flèche déplace le focus vers le voisin.
  await islands.nth(e.a).focus();
  await page.keyboard.press(dir);
  await expect(islands.nth(e.b)).toBeFocused();
  await page.keyboard.press(horizontal ? 'ArrowLeft' : 'ArrowUp');
  await expect(islands.nth(e.a)).toBeFocused();

  // Espace sélectionne, la flèche pose, double, puis retire le pont.
  await page.keyboard.press('Space');
  await expect(islands.nth(e.a)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press(dir);
  await expect(page.locator('.pass-bridge')).toHaveCount(1);
  await page.keyboard.press(dir);
  await expect(page.locator('.pass-bridge')).toHaveCount(2);
  await page.keyboard.press(dir);
  await expect(page.locator('.pass-bridge')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(islands.nth(e.a)).toHaveAttribute('aria-pressed', 'false');

  // Recommencer est inactif quand le plan est vide, actif ensuite.
  await expect(page.getByRole('button', { name: 'Recommencer' })).toBeDisabled();
  await islands.nth(e.a).click();
  await islands.nth(e.b).click();
  await expect(page.locator('.pass-bridge')).toHaveCount(1);
  await page.getByRole('button', { name: 'Recommencer' }).click();
  await expect(page.locator('.pass-bridge')).toHaveCount(0);
});

test('Passerelles : partie complète à la souris, îlots marqués, écran de résultat', async ({ page }) => {
  const { puzzle, solution, edges } = today();

  await login(page);
  await page.getByRole('button', { name: /Passerelles/ }).click();
  const islands = page.locator('.pass-island');
  await expect(islands).toHaveCount(puzzle.islands.length);
  await expect(page.getByRole('status')).toContainText(`Îlots complets : 0 / ${puzzle.islands.length}`);

  const last = solution.reduce((m, w, k) => (w > 0 ? k : m), -1);
  for (const [k, w] of solution.entries()) {
    if (w === 0) continue;
    const e = edges[k]!;
    await page.keyboard.press('Escape');
    await islands.nth(e.a).click();
    for (let i = 0; i < w; i++) await islands.nth(e.b).click();
    // Le dernier pont résout le plan et ouvre l'écran de résultat.
    if (k !== last) await expect(page.locator(`.pass-bridge[data-edge="${k}"]`)).toHaveCount(w);
  }

  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});
