// Démo guidée d'Interlude : une vidéo 1280×720 et des captures par page et par état.
// Tout est simulé : faux Orqea (e2e/fake-orqea-server.mjs), vrai serveur Interlude, aucun service réel.
// Les puzzles du jour sont résolus avec les solveurs/générateurs de src/games/*/logic.ts (jamais en dur).
// Sortie : demo/out/interlude-demo.webm et demo/out/screenshots/*.png (voir demo/DEMO.md).
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { acceptNotice, control, registerUser } from '../e2e/orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { beatTimes, generate as genCadence } from '../src/games/cadence/logic';
import { generate as genEntracte, solveOne } from '../src/games/entracte/logic';
import { generate as genFocus } from '../src/games/focus/logic';
import { generate as genPausa, type PausaPuzzle } from '../src/games/pausa/logic';
import { differsByOneLetter, generate as genRelais } from '../src/games/relais/logic';
import { ACCEPTED } from '../src/games/relais/accepted';
import { generate as genRespire, isSolved as respireSolved, neighbors, type RespirePuzzle } from '../src/games/respire/logic';
import { generate as genSidequest } from '../src/games/sidequest/logic';
import { COLUMNS, generate as genSprint } from '../src/games/sprint/logic';

const OUT = path.resolve(import.meta.dirname, 'out');
const SHOTS = path.join(OUT, 'screenshots');
const VIDEO_TMP = path.join(OUT, '.video');
const VIDEO = path.join(OUT, 'interlude-demo.webm');
const BASE = 'http://localhost:4173';
const VIEWPORT = { width: 1280, height: 720 };
const TEAM = 'board-demo-interlude';

const seed = (id: string): ReturnType<typeof createRng> => createRng(dailySeed(id, dayKey()));

/** Planchers de plausibilité du serveur (server/src/verify.ts) : une victoire plus rapide serait refusée. */
const FLOOR_MS = { entracte: 10_000, pausa: 8_000, respire: 6_000, focus: 6_000, sprint: 12_000 } as const;

let shotNo = 0;
async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  shotNo += 1;
  await page.screenshot({ path: path.join(SHOTS, `${String(shotNo).padStart(2, '0')}-${name}.png`), fullPage });
}

/** Petite pause pour que la vidéo reste lisible. */
const beat = (page: Page, ms = 900): Promise<void> => page.waitForTimeout(ms);

/** Attend que `ms` se soient écoulés depuis l'ouverture du jeu (plancher serveur). */
async function until(page: Page, openedAt: number, ms: number): Promise<void> {
  const left = openedAt + ms + 1_500 - Date.now();
  if (left > 0) await page.waitForTimeout(left);
}

async function openGame(page: Page, name: RegExp): Promise<number> {
  await page.getByRole('button', { name }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  return Date.now();
}

/** Écran de résultat : le classement du jour est chargé (résultat accepté par le serveur). */
async function expectResult(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.social-block').getByRole('listitem').first()).toBeVisible({ timeout: 20_000 });
}

async function backHome(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
  await expect(page.getByRole('heading', { name: 'Interlude' })).toBeVisible();
}

// --- Solveurs (pas de solution en dur : tout vient de la graine du jour) ------------------------

function solvePausa(p: PausaPuzzle): number[] {
  const { size, zones } = p;
  const cols: number[] = [];
  const usedCol = new Set<number>();
  const usedZone = new Set<number>();
  const rec = (r: number): boolean => {
    if (r === size) return true;
    for (let c = 0; c < size; c++) {
      const prev = cols[r - 1];
      if (prev !== undefined && Math.abs(c - prev) <= 1) continue;
      const z = zones[r * size + c] as number;
      if (usedCol.has(c) || usedZone.has(z)) continue;
      cols[r] = c;
      usedCol.add(c);
      usedZone.add(z);
      if (rec(r + 1)) return true;
      usedCol.delete(c);
      usedZone.delete(z);
    }
    return false;
  };
  if (!rec(0)) throw new Error('Pausa : aucune solution');
  return cols.map((c, r) => r * size + c);
}

function solveRespire(p: RespirePuzzle): number[] {
  const { size: n, numbers } = p;
  const total = n * n;
  const last = Math.max(...numbers);
  const path: number[] = [numbers.indexOf(1)];
  const seen = new Set<number>(path);
  const rec = (next: number): boolean => {
    if (path.length === total) return respireSolved(p, path);
    for (const j of neighbors(path[path.length - 1] as number, n)) {
      const v = numbers[j] as number;
      if (seen.has(j) || (v !== 0 && v !== next) || (v === last && path.length !== total - 1)) continue;
      path.push(j);
      seen.add(j);
      if (rec(v === next ? next + 1 : next)) return true;
      path.pop();
      seen.delete(j);
    }
    return false;
  };
  if (!rec(2)) throw new Error('Respire : aucune solution');
  return path;
}

function relaisChain(start: string, end: string): string[] {
  const prev = new Map<string, string>([[start, start]]);
  const queue = [start];
  for (let i = 0; i < queue.length && !prev.has(end); i++) {
    const w = queue[i] as string;
    for (const x of ACCEPTED) {
      if (!prev.has(x) && differsByOneLetter(w, x)) {
        prev.set(x, w);
        queue.push(x);
      }
    }
  }
  const chain = [end];
  while (chain[0] !== start) chain.unshift(prev.get(chain[0] as string) as string);
  return chain.slice(1);
}

// --- Les 8 jeux : état initial, partie en cours, victoire ---------------------------------------

type Play = (page: Page, name: string) => Promise<void>;

const GAMES: { id: string; label: RegExp; play: Play }[] = [
  {
    id: 'pausa',
    label: /Pausa/,
    async play(page, name) {
      const openedAt = await openGame(page, /Pausa/);
      await expect(page.locator('.pausa-cell')).toHaveCount(49);
      await beat(page, 1500);
      await shot(page, `${name}-initial`);
      const cells = solvePausa(genPausa(seed('pausa')));
      for (const [k, i] of cells.entries()) {
        if (k === cells.length - 1) await until(page, openedAt, FLOOR_MS.pausa);
        const cell = page.locator('.pausa-cell').nth(i);
        await cell.click(); // croix
        await cell.click(); // pause
        await beat(page, 350);
        if (k === 3) await shot(page, `${name}-en-cours`);
      }
    },
  },
  {
    id: 'respire',
    label: /Respire/,
    async play(page, name) {
      const openedAt = await openGame(page, /Respire/);
      await beat(page, 1500);
      await shot(page, `${name}-initial`);
      const route = solveRespire(genRespire(seed('respire')));
      const cells = page.locator('.respire-cell');
      await cells.nth(route[0] as number).click();
      const n = Math.round(Math.sqrt(route.length));
      for (let k = 1; k < route.length; k++) {
        if (k === route.length - 1) await until(page, openedAt, FLOOR_MS.respire);
        const d = (route[k] as number) - (route[k - 1] as number);
        await page.keyboard.press(d === 1 ? 'ArrowRight' : d === -1 ? 'ArrowLeft' : d === n ? 'ArrowDown' : 'ArrowUp');
        await beat(page, 220);
        if (k === Math.floor(route.length / 2)) await shot(page, `${name}-en-cours`);
      }
    },
  },
  {
    id: 'entracte',
    label: /Entracte/,
    async play(page, name) {
      const openedAt = await openGame(page, /Entracte/);
      await expect(page.locator('.entracte-cell')).toHaveCount(36);
      await beat(page, 1500);
      await shot(page, `${name}-initial`);
      const puzzle = genEntracte(seed('entracte'));
      const sol = solveOne(puzzle);
      if (!sol) throw new Error('Entracte : aucune solution');
      const todo = puzzle.cells.flatMap((v, i) => (v === -1 ? [i] : []));
      for (const [k, i] of todo.entries()) {
        if (k === todo.length - 1) await until(page, openedAt, FLOOR_MS.entracte);
        const cell = page.locator('.entracte-cell').nth(i);
        await cell.click(); // ☀
        if (sol[i] === 1) await cell.click(); // ☾
        await beat(page, 180);
        if (k === Math.floor(todo.length / 2)) await shot(page, `${name}-en-cours`);
      }
    },
  },
  {
    id: 'sidequest',
    label: /Sidequest/,
    async play(page, name) {
      const openedAt = await openGame(page, /Sidequest/);
      await beat(page, 1500);
      await shot(page, `${name}-initial`);
      const target = genSidequest(seed('sidequest')).target;
      const wrong = target === 'TABLE' ? 'ECOLE' : 'TABLE';
      const input = page.getByLabel(/Votre mot de 5 lettres/);
      // Un premier essai (indices de proximité), puis le mot caché.
      for (const word of [wrong, target]) {
        if (word === target) await until(page, openedAt, 8_000); // 4 s par essai
        for (const l of word) {
          await page.getByRole('button', { name: new RegExp(`^${l}(,|$)`) }).click(); // le nom porte l’indice : « E, bien placée »
          await beat(page, 120);
        }
        await expect(input).toHaveValue(word);
        await beat(page, 400);
        await page.getByRole('button', { name: 'Entrer', exact: true }).click();
        await beat(page, 1200);
        if (word === wrong) await shot(page, `${name}-en-cours`);
      }
    },
  },
  {
    id: 'sprint',
    label: /Sprint/,
    async play(page, name) {
      const openedAt = await openGame(page, /Sprint/);
      await expect(page.locator('.sprint-queue .sprint-card')).toHaveCount(12);
      await beat(page, 1500);
      await shot(page, `${name}-initial`);
      const cards = genSprint(seed('sprint')).cards;
      for (const [k, card] of cards.entries()) {
        if (k === cards.length - 1) await until(page, openedAt, FLOOR_MS.sprint);
        await page.keyboard.press(String(COLUMNS.findIndex((c) => c.id === card.column) + 1));
        await beat(page, 450);
        if (k === 5) await shot(page, `${name}-en-cours`);
      }
    },
  },
  {
    id: 'relais',
    label: /Relais/,
    async play(page, name) {
      const openedAt = await openGame(page, /Relais/);
      await expect(page.getByText(/Longueur optimale/)).toBeVisible();
      await beat(page, 1500);
      await shot(page, `${name}-initial`);
      const { start, end } = genRelais(seed('relais'));
      const words = relaisChain(start, end);
      const input = page.getByLabel(/Mot suivant/);
      for (const [k, w] of words.entries()) {
        if (k === words.length - 1) await until(page, openedAt, 3_000 * words.length);
        await input.fill(w.toLowerCase());
        await beat(page, 500);
        await input.press('Enter');
        await beat(page, 900);
        if (k === 1) await shot(page, `${name}-en-cours`);
      }
    },
  },
  {
    id: 'focus',
    label: /Focus/,
    async play(page, name) {
      const openedAt = await openGame(page, /Focus/);
      await expect(page.locator('.focus-card')).toHaveCount(16);
      await beat(page, 1500);
      await shot(page, `${name}-initial`);
      const cards = genFocus(seed('focus')).cards;
      const pairs = new Map<string, number[]>();
      cards.forEach((s, i) => pairs.set(s, [...(pairs.get(s) ?? []), i]));
      const list = [...pairs.values()];
      for (const [k, [a, b]] of list.entries()) {
        if (k === list.length - 1) await until(page, openedAt, FLOOR_MS.focus);
        await page.locator('.focus-card').nth(a as number).click();
        await beat(page, 350);
        await page.locator('.focus-card').nth(b as number).click();
        await beat(page, 450);
        if (k === 3) await shot(page, `${name}-en-cours`);
      }
    },
  },
  {
    id: 'cadence',
    label: /Cadence/,
    async play(page, name) {
      await openGame(page, /Cadence/);
      const pad = page.locator('.cadence-pad');
      await expect(pad).toHaveText(/commencer/);
      await beat(page, 1500);
      await shot(page, `${name}-initial`);
      // Les taps partent de la page elle-même, calés sur le calendrier du jour : la latence de
      // Playwright ferait rater la fenêtre de ±140 ms. Le premier tap lance la séquence.
      const times = beatTimes(genCadence(seed('cadence')));
      const run = page.evaluate(
        (beats) =>
          new Promise<void>((resolve) => {
            const padEl = document.querySelector<HTMLElement>('.cadence-pad');
            if (!padEl) throw new Error('pad introuvable');
            const press = (): void => {
              padEl.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
            };
            press(); // démarre la séquence (t = 0)
            const t0 = performance.now();
            let i = 0;
            const tick = (): void => {
              const t = performance.now() - t0;
              while (i < beats.length && t >= (beats[i] as number)) {
                press();
                i += 1;
              }
              if (i < beats.length) requestAnimationFrame(tick);
              else resolve();
            };
            requestAnimationFrame(tick);
          }),
        times,
      );
      await beat(page, 6_000);
      await shot(page, `${name}-en-cours`);
      await run;
    },
  },
];

async function playGame(page: Page, g: (typeof GAMES)[number]): Promise<void> {
  const name = `jeu-${g.id}`;
  await g.play(page, name);
  await expectResult(page);
  await beat(page, 800);
  await shot(page, `${name}-resolu`);
  await beat(page, 1200);
}

// --- Parcours ------------------------------------------------------------------------------------

test('parcours guidé d’Interlude (vidéo + captures)', async ({ browser, request }) => {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(SHOTS, { recursive: true });

  const context = await browser.newContext({
    baseURL: BASE,
    viewport: VIEWPORT,
    locale: 'fr-FR',
    recordVideo: { dir: VIDEO_TMP, size: VIEWPORT },
  });
  const page = await context.newPage();

  // 1. Sans session : Interlude ne s'ouvre que depuis Orqea (carte 270 : rien de public, aucun jeu présenté).
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/Pausa|Sprint|Esquisse/);
  await beat(page, 2000);
  await shot(page, 'sans-session');
  await shot(page, 'sans-session-pleine-page', true);
  // Les pages légales restent lisibles sans session.
  await page.getByRole('link', { name: 'Confidentialité' }).click();
  await expect(page.getByRole('heading', { name: 'Confidentialité', level: 1 })).toBeVisible();
  await beat(page, 1500);
  await shot(page, 'sans-session-confidentialite');

  // 2. Arrivée depuis Orqea simulé : `#orqea_token=…`, nom et équipe fournis par le faux Orqea.
  const alice = await registerUser(request, 'Alice Martin', TEAM);
  const bob = await registerUser(request, 'Bob Durand', TEAM);
  await control(request, '/agents', {
    tasks: [
      { id: 't1', title: 'Rédiger le rapport trimestriel', progress: 0.62 },
      { id: 't2', title: 'Trier les tickets entrants', progress: 0.25 },
    ],
    done: [],
  });
  // Orqea ouvre Interlude par un chargement complet de la nouvelle URL (le fragment seul ne recharge pas).
  await page.goto('about:blank');
  await page.goto(`/#orqea_token=${alice.token}`);
  await shot(page, 'notice-premiere-connexion');
  await acceptNotice(page);
  await expect(page.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();
  await expect(page.getByRole('button', { name: /Pausa/ })).toBeVisible();
  await page.getByText('À propos d’Interlude').click(); // présentation des jeux : derrière la session seulement
  await expect(page.locator('li.presentation-game').first()).toBeVisible();
  await expect(page.locator('.orqea-tasks li')).toHaveCount(2, { timeout: 15_000 });
  await beat(page, 2500);
  await shot(page, 'arrivee-orqea-accueil');

  // 3. Les 8 jeux, du puzzle du jour à la victoire.
  for (const g of GAMES) {
    if (g.id === 'sprint') {
      // Une tâche d'agent se termine pendant la partie : notification Orqea.
      await control(request, '/agents', {
        tasks: [{ id: 't2', title: 'Trier les tickets entrants', progress: 0.9 }],
        done: [{ taskId: 't1', title: 'Rédiger le rapport trimestriel', at: new Date().toISOString() }],
      });
    }
    await playGame(page, g);
    if (g.id === 'sprint') {
      // Défi : depuis le résultat de Sprint, l'auteur crée un lien pour un coéquipier.
      await page.getByRole('button', { name: 'Défier un membre' }).click();
      await page.getByRole('button', { name: 'Créer le défi' }).click();
      const link = await page.getByLabel('Lien du défi').inputValue();
      await beat(page, 1200);
      await shot(page, 'defi-cree');
      await challengeRecipient(browser, bob.token, link);
    }
    if (g.id === 'pausa') {
      await page.getByRole('button', { name: 'Partager dans l’espace d’équipe' }).click();
      await expect(page.getByText('publié dans l’espace d’équipe')).toBeVisible();
      await beat(page, 800);
      await shot(page, 'resultat-partage');
    }
    await backHome(page);
    await beat(page, 600);
  }

  // 4. Accueil après les 8 jeux, puis l'espace d'équipe : classements, série, fil, défis.
  await shot(page, 'accueil-8-jeux-resolus');
  await page.getByRole('link', { name: 'Équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Équipe', level: 1 })).toBeVisible();
  await expect(page.getByText(/Série en cours/)).toContainText(/[1-9]/);
  await expect.poll(() => page.locator('main h3').count()).toBeGreaterThanOrEqual(GAMES.length); // la démo ne joue pas tous les jeux
  await expect(page.locator('.feed')).toContainText('Interlude');
  await beat(page, 2500);
  await shot(page, 'equipe-classement-serie');
  await shot(page, 'equipe-pleine-page', true);
  await page.locator('.challenges').scrollIntoViewIfNeeded();
  await beat(page, 1500);
  await shot(page, 'equipe-defis');

  // 5. Pages légales, puis déconnexion : après rechargement, le serveur ne sert plus que la page « s'ouvre depuis Orqea ».
  await page.goto('/#/mentions-legales');
  await expect(page.getByRole('heading', { name: 'Mentions légales', level: 1 })).toBeVisible();
  await beat(page, 1800);
  await shot(page, 'mentions-legales');
  await page.goto('/#/equipe');
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  await beat(page, 2500);
  await shot(page, 'deconnecte-sans-session');

  await context.close();
  await page.video()?.saveAs(VIDEO);
  rmSync(VIDEO_TMP, { recursive: true, force: true });
});

/** Le coéquipier ouvre le lien de défi, joue Sprint (sans vidéo) et voit le verdict. */
async function challengeRecipient(browser: Browser, token: string, link: string): Promise<void> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'fr-FR' });
  const p = await ctx.newPage();
  await p.goto(`/#orqea_token=${token}`);
  await acceptNotice(p);
  await expect(p.getByText('Connecté via Orqea : Bob Durand')).toBeVisible();
  await p.goto(link);
  await p.reload();
  const accept = p.getByRole('button', { name: 'Relever le défi' });
  await expect(accept).toBeVisible({ timeout: 15_000 });
  await p.waitForTimeout(800);
  await shot(p, 'defi-recu-coequipier');
  await accept.click();
  await expect(p.getByRole('timer')).toBeVisible();
  const openedAt = Date.now();
  const cards = genSprint(seed('sprint')).cards;
  for (const [k, card] of cards.entries()) {
    if (k === cards.length - 1) await until(p, openedAt, FLOOR_MS.sprint);
    await p.keyboard.press(String(COLUMNS.findIndex((c) => c.id === card.column) + 1));
    await p.waitForTimeout(150);
  }
  await expect(p.getByRole('status').filter({ hasText: /Gagné|Perdu|Égalité/ })).toBeVisible({ timeout: 20_000 });
  await shot(p, 'defi-verdict');
  await ctx.close();
}
