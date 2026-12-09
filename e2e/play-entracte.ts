// Aide e2e : résout l'Entracte du jour (jeu réel, solveur du dépôt) pour obtenir une victoire.
// Le serveur impose un temps minimal (MIN_SOLVE_MS.entracte) sous lequel une victoire est refusée (422 too_fast) :
// l'aide attend donc ce plancher (mesuré depuis son appel, toujours postérieur au départ) avant de cliquer.
import { expect, type Page } from '@playwright/test';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { generate, solveOne } from '../src/games/entracte';

export const ENTRACTE = /Entracte/;
const FLOOR_MS = 10_500;

/** Ouvre la carte Entracte, attend le chrono, puis résout la grille jusqu'à la victoire (écran « Bravo »). */
export async function playEntracteToVictory(page: Page, opts: { day?: string; open?: boolean; challenge?: boolean } = {}): Promise<void> {
  if (opts.open !== false) await page.getByRole('button', { name: ENTRACTE }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  const puzzle = generate(createRng(dailySeed('entracte', opts.day ?? dayKey())));
  const solution = solveOne(puzzle);
  if (!solution) throw new Error('entracte : aucune solution');
  await page.waitForTimeout(FLOOR_MS);
  const cells = page.locator('.entracte-cell');
  await expect(cells).toHaveCount(puzzle.size * puzzle.size);
  for (let i = 0; i < solution.length; i++) {
    if (puzzle.cells[i] !== -1) continue;
    // Vide -> ☀ (1 clic) -> ☾ (2 clics).
    const clicks = solution[i] === 0 ? 1 : 2;
    // dispatchEvent : sur mobile (360 px), l'overlay des agents recouvre le bas de la grille et intercepterait un vrai clic.
    for (let c = 0; c < clicks; c++) await cells.nth(i).dispatchEvent('click');
  }
  // En défi, l'écran final est le verdict du défi (et non « Bravo »).
  if (!opts.challenge) await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
}
