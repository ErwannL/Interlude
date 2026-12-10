// Parcours complets au clavier seul (Tab, flèches, Entrée, Espace, saisie) : Pausa, Respire, Sidequest.
// La solution vient des solveurs du dépôt ; la souris n'est utilisée que pour ouvrir la carte du jeu.
// Le serveur refuse une victoire plus rapide que MIN_SOLVE_MS (422 too_fast) : on attend ce plancher avant de conclure.
import { expect, test, type Page } from '@playwright/test';
import { login } from './orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { generate as generatePausa, solveOne as solvePausa } from '../src/games/pausa/logic';
import { generate as generateRespire, solveOne as solveRespire } from '../src/games/respire/logic';
import { sidequestGame } from '../src/games/sidequest';
import { ACCEPTED } from '../src/games/sidequest/words';

/** Tab jusqu'à ce que l'élément qui a le focus corresponde au sélecteur (borné : échoue si le jeu n'est pas atteignable). */
async function tabTo(page: Page, selector: string): Promise<void> {
  for (let i = 0; i < 40; i++) {
    if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab n'atteint jamais ${selector}`);
}

const activeIndex = (page: Page, cls: string): Promise<number> =>
  page.evaluate((c) => [...document.querySelectorAll(`.${c}`)].indexOf(document.activeElement as Element), cls);

/** Déplace le focus (flèches seules) d'une case à l'autre d'une grille n x n. */
async function arrowTo(page: Page, cls: string, n: number, target: number): Promise<void> {
  const from = await activeIndex(page, cls);
  expect(from).toBeGreaterThanOrEqual(0);
  const dr = Math.floor(target / n) - Math.floor(from / n);
  const dc = (target % n) - (from % n);
  for (let k = 0; k < Math.abs(dr); k++) await page.keyboard.press(dr > 0 ? 'ArrowDown' : 'ArrowUp');
  for (let k = 0; k < Math.abs(dc); k++) await page.keyboard.press(dc > 0 ? 'ArrowRight' : 'ArrowLeft');
  expect(await activeIndex(page, cls)).toBe(target);
}

test('Pausa : grille résolue au clavier seul @multi', async ({ page }) => {
  const puzzle = generatePausa(createRng(dailySeed('pausa', dayKey())));
  const solution = solvePausa(puzzle);
  if (!solution) throw new Error('pausa : aucune solution');
  await login(page);
  await page.getByRole('button', { name: /Pausa/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.waitForTimeout(8_500);

  await tabTo(page, '.pausa-cell');
  for (const i of [...solution].sort((a, b) => a - b)) {
    await arrowTo(page, 'pausa-cell', puzzle.size, i);
    await page.keyboard.press('Space'); // croix
    await page.keyboard.press('Enter'); // pupitre
    await expect(page.locator('.pausa-cell').nth(i)).toHaveAttribute('aria-label', /pupitre/);
  }
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});

test('Respire : tracé complet aux flèches, du 1 au dernier numéro @multi', async ({ page }) => {
  const puzzle = generateRespire(createRng(dailySeed('respire', dayKey())));
  const path = solveRespire(puzzle);
  if (!path) throw new Error('respire : aucune solution');
  const n = Math.round(Math.sqrt(puzzle.numbers.length));
  await login(page);
  await page.getByRole('button', { name: /Respire/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.waitForTimeout(6_500);

  await tabTo(page, '.respire-cell');
  await arrowTo(page, 'respire-cell', n, path[0] as number);
  await page.keyboard.press('Enter'); // pose le 1
  await expect(page.getByRole('status').filter({ hasText: `Tracé : 1 / ${n * n}` })).toBeVisible();
  for (let k = 1; k < path.length; k++) {
    const d = (path[k] as number) - (path[k - 1] as number);
    await page.keyboard.press(d === 1 ? 'ArrowRight' : d === -1 ? 'ArrowLeft' : d === n ? 'ArrowDown' : 'ArrowUp');
  }
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});

test('Sidequest : mot trouvé au clavier seul (un essai raté, puis le mot du jour)', async ({ page }) => {
  const target = sidequestGame.generate(createRng(dailySeed('sidequest', dayKey()))).target;
  const wrong = ACCEPTED.find((w) => w.length === 5 && w !== target) as string;
  await login(page);
  await page.getByRole('button', { name: /Sidequest/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.waitForTimeout(8_500);

  await tabTo(page, 'input');
  await page.keyboard.type(wrong);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('list', { name: 'Historique des essais' }).locator('li .sq-word').first()).toHaveText(wrong);
  // Le focus revient seul dans le champ : on saisit directement.
  await page.keyboard.type(target);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});
