// Parcours complets au clavier seul (Tab, flèches, Entrée, Espace, saisie) : Pausa, Respire, Sidequest, Sprint, Relais, Focus,
// Cadence (mode détendu), Esquisse et Passerelles (Entracte : e2e/entracte.spec.ts).
// La solution vient des solveurs du dépôt ; la souris n'est utilisée que pour ouvrir la carte du jeu.
// Le serveur refuse une victoire plus rapide que MIN_SOLVE_MS (422 too_fast) : on attend ce plancher avant de conclure.
import { expect, test, type Page } from '@playwright/test';
import { login } from './orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { generate as generatePausa, solveOne as solvePausa } from '../src/games/pausa/logic';
import { generate as generateRespire, solveOne as solveRespire } from '../src/games/respire/logic';
import { sidequestGame } from '../src/games/sidequest';
import { ACCEPTED } from '../src/games/sidequest/words';
import { COLUMNS, generate as generateSprint } from '../src/games/sprint/logic';
import { ACCEPTED as RELAIS_WORDS } from '../src/games/relais/accepted';
import { differsByOneLetter, generate as generateRelais } from '../src/games/relais/logic';
import { generate as generateFocus } from '../src/games/focus/logic';
import { LEAD_IN, RELAXED_SLOWDOWN, beatTimes, generate as generateCadence } from '../src/games/cadence/logic';
import { generate as generateEsquisse, solveOne as solveEsquisse } from '../src/games/esquisse/logic';
import { edgesOf, generate as generatePasserelles, solveOne as solvePasserelles } from '../src/games/passerelles/logic';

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

test('Sprint : 12 cartes rangées au clavier seul (touches 1 à 3)', async ({ page }) => {
  const puzzle = generateSprint(createRng(dailySeed('sprint', dayKey())));
  await login(page);
  await page.getByRole('button', { name: /Sprint/ }).click();
  await expect(page.locator('.sprint-queue .sprint-card')).toHaveCount(puzzle.cards.length);
  await page.waitForTimeout(puzzle.cards.length * 1_000 + 500); // plancher : 1 s par carte
  for (const card of puzzle.cards) await page.keyboard.press(String(COLUMNS.findIndex((c) => c.id === card.column) + 1));
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});

/** Plus court chemin start -> end dans le graphe « une lettre de différence » (le puzzle garantit qu'il est unique). */
function relaisPath(start: string, end: string): string[] {
  const buckets = new Map<string, string[]>();
  for (const w of RELAIS_WORDS) {
    for (let i = 0; i < 4; i++) {
      const k = `${w.slice(0, i)}_${w.slice(i + 1)}`;
      buckets.set(k, [...(buckets.get(k) ?? []), w]);
    }
  }
  const prev = new Map<string, string>([[start, '']]);
  const queue = [start];
  for (let h = 0; h < queue.length && !prev.has(end); h++) {
    const w = queue[h] as string;
    for (let i = 0; i < 4; i++)
      for (const n of buckets.get(`${w.slice(0, i)}_${w.slice(i + 1)}`) ?? [])
        if (!prev.has(n)) {
          prev.set(n, w);
          queue.push(n);
        }
  }
  const path = [end];
  while (path[0] !== start) path.unshift(prev.get(path[0] as string) as string);
  return path;
}

test('Relais : chaîne complète saisie au clavier seul', async ({ page }) => {
  const puzzle = generateRelais(createRng(dailySeed('relais', dayKey())));
  const path = relaisPath(puzzle.start, puzzle.end);
  expect(path.every((w, i) => i === 0 || differsByOneLetter(path[i - 1] as string, w))).toBe(true);
  await login(page);
  await page.getByRole('button', { name: /Relais/ }).click();
  await expect(page.getByRole('list', { name: 'Chaîne de mots' })).toBeVisible();
  await page.waitForTimeout((path.length - 1) * 3_000 + 500); // plancher : 3 s par mot ajouté

  await tabTo(page, 'input');
  for (const word of path.slice(1)) {
    await page.keyboard.type(word.toLowerCase());
    await page.keyboard.press('Enter');
  }
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});

test('Focus : toutes les paires retournées au clavier seul (flèches, Entrée, Espace) @multi', async ({ page }) => {
  const puzzle = generateFocus(createRng(dailySeed('focus', dayKey())));
  const cols = 4;
  const pairs = new Map<string, number[]>();
  puzzle.cards.forEach((c, i) => pairs.set(c, [...(pairs.get(c) ?? []), i]));
  await login(page);
  await page.getByRole('button', { name: /Focus/ }).click();
  await expect(page.locator('.focus-card')).toHaveCount(puzzle.cards.length);
  await page.waitForTimeout(6_500);

  await tabTo(page, '.focus-card');
  for (const [a, b] of pairs.values()) {
    for (const [k, i] of [a, b].entries()) {
      await arrowTo(page, 'focus-card', cols, i as number);
      await page.keyboard.press(k === 0 ? 'Enter' : 'Space');
    }
  }
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});

// Cadence est un jeu de rythme : au clavier, le mode détendu (WCAG 2.2.1 : rythme ralenti, fenêtres élargies) le rend jouable.
// La case et le jeu s'actionnent au clavier ; chaque tap est un appui réel sur Espace, cadencé depuis la page (pas de dérive).
test('Cadence : séquence ralentie jouée au clavier seul (mode détendu, Espace)', async ({ page }) => {
  test.setTimeout(150_000);
  const times = beatTimes(generateCadence(createRng(dailySeed('cadence', dayKey()))), LEAD_IN, RELAXED_SLOWDOWN);
  await login(page);
  await tabTo(page, '#relaxed-mode');
  await page.keyboard.press('Space');
  await expect(page.locator('#relaxed-mode')).toBeChecked();
  await page.getByRole('button', { name: /Cadence/ }).click();
  await expect(page.locator('.cadence-pad')).toBeFocused(); // le pad a le focus à l'ouverture

  await page.keyboard.press('Space'); // premier tap : lance la séquence
  const t0 = await page.evaluate(() => performance.now());
  for (const b of times) {
    await page.evaluate(([start, at]) => new Promise<void>((r) => setTimeout(r, Math.max(0, (start as number) + (at as number) - performance.now()))), [t0, b]);
    await page.keyboard.press('Space');
  }
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible({ timeout: 90_000 });
});

test('Esquisse : image reconstituée au clavier seul (flèches, Espace)', async ({ page }) => {
  const puzzle = generateEsquisse(createRng(dailySeed('esquisse', dayKey())));
  const image = solveEsquisse(puzzle);
  if (!image) throw new Error('esquisse : aucune solution');
  await login(page);
  await page.getByRole('button', { name: /Esquisse/ }).click();
  await expect(page.locator('.esquisse-cell')).toHaveCount(puzzle.size * puzzle.size);
  await page.waitForTimeout(12_500);

  await tabTo(page, '.esquisse-cell');
  for (const [i, v] of image.entries()) {
    if (v !== 1) continue;
    await arrowTo(page, 'esquisse-cell', puzzle.size, i);
    await page.keyboard.press('Space');
  }
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});

test('Passerelles : ponts posés au clavier seul (flèches, Espace, Échap)', async ({ page }) => {
  const puzzle = generatePasserelles(createRng(dailySeed('passerelles', dayKey())));
  const solution = solvePasserelles(puzzle) as number[];
  const edges = edgesOf(puzzle);
  const n = puzzle.size;
  const key = (from: number, to: number): string => {
    const [a, b] = [puzzle.islands[from]!.cell, puzzle.islands[to]!.cell];
    if (Math.floor(a / n) === Math.floor(b / n)) return b > a ? 'ArrowRight' : 'ArrowLeft';
    return b > a ? 'ArrowDown' : 'ArrowUp';
  };
  /** Itinéraire de focus sans sélection : les flèches passent d'îlot voisin en îlot voisin (le plan est connexe). */
  const route = (from: number, to: number): number[] => {
    const prev = new Map<number, number>([[from, -1]]);
    const queue = [from];
    for (let h = 0; h < queue.length && !prev.has(to); h++)
      for (const e of edges) {
        const cur = queue[h] as number;
        const next = e.a === cur ? e.b : e.b === cur ? e.a : -1;
        if (next >= 0 && !prev.has(next)) {
          prev.set(next, cur);
          queue.push(next);
        }
      }
    const out = [to];
    while (out[0] !== from) out.unshift(prev.get(out[0] as number) as number);
    return out;
  };

  await login(page);
  await page.getByRole('button', { name: /Passerelles/ }).click();
  const islands = page.locator('.pass-island');
  await expect(islands).toHaveCount(puzzle.islands.length);
  await page.waitForTimeout(8_500);

  await tabTo(page, '.pass-island');
  let at = await activeIndex(page, 'pass-island');
  for (const [k, w] of solution.entries()) {
    if (w === 0) continue;
    const e = edges[k]!;
    const steps = route(at, e.a);
    for (let s = 1; s < steps.length; s++) {
      await page.keyboard.press(key(steps[s - 1] as number, steps[s] as number));
      await expect(islands.nth(steps[s] as number)).toBeFocused();
    }
    await page.keyboard.press('Space'); // sélectionne l'îlot
    for (let i = 0; i < w; i++) await page.keyboard.press(key(e.a, e.b)); // une flèche par pont
    await expect(page.locator(`.pass-bridge[data-edge="${k}"]`)).toHaveCount(w);
    await page.keyboard.press('Escape');
    at = e.a;
  }
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
});
