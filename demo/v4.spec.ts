// Revue visuelle : chaque jeu en cours de partie et résolu, en bureau (1280x800) et mobile (390x844).
// Lancer après `npm run build` : npx playwright test --config demo/v4.config.ts
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { acceptNotice, control, registerUser } from '../e2e/orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { generate as genCadence } from '../src/games/cadence/logic';
import { beatTimes, LEAD_IN } from '../src/games/cadence/logic';
import { generate as genEntracte, solveOne as solveEntracte } from '../src/games/entracte';
import { generate as genEsquisse, solveOne as solveEsquisse } from '../src/games/esquisse';
import { generate as genFocus } from '../src/games/focus/logic';
import { generate as genPass, solveOne as solvePass } from '../src/games/passerelles';
import { edgesOf } from '../src/games/passerelles/logic';
import { generate as genPausa, solveOne as solvePausa } from '../src/games/pausa/logic';
import { ACCEPTED as RELAIS_WORDS } from '../src/games/relais/accepted';
import { differsByOneLetter, generate as genRelais } from '../src/games/relais/logic';
import { generate as genRespire, solveOne as solveRespire } from '../src/games/respire';
import { SOLUTIONS } from '../src/games/sidequest/words';
import { generate as genSide } from '../src/games/sidequest/logic';
import { COLUMNS, generate as genSprint } from '../src/games/sprint/logic';

const OUT = process.env['V4_OUT'] ?? path.resolve(import.meta.dirname, 'out/v4-work');
const DSF = Number(process.env['V4_DSF'] ?? '1');
const ONLY = process.env['V4_ONLY'];
const RM = process.env['V4_REDUCED'] === '1';
mkdirSync(OUT, { recursive: true });

const day = dayKey();
const rng = (id: string) => createRng(dailySeed(id, day));
const VIEWPORTS = {
  bureau: { viewport: { width: 1280, height: 800 }, isMobile: false },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true },
} as const;

type Shot = (stage: 'jeu' | 'resolu') => Promise<void>;
interface Ctx {
  page: Page;
  shot: Shot;
}

/** Relais : plus court chemin par recherche en largeur sur la liste de mots acceptés. */
function relaisPath(start: string, end: string): string[] {
  const prev = new Map<string, string>([[start, '']]);
  const queue = [start];
  while (queue.length > 0) {
    const w = queue.shift() as string;
    if (w === end) break;
    for (const n of RELAIS_WORDS) if (!prev.has(n) && differsByOneLetter(w, n)) {
        prev.set(n, w);
        queue.push(n);
      }
  }
  const out = [end];
  while (out[0] !== start) out.unshift(prev.get(out[0] as string) as string);
  return out;
}

const PLAYS: Record<string, (c: Ctx) => Promise<void>> = {
  async entracte({ page, shot }) {
    const puzzle = genEntracte(rng('entracte'));
    const sol = solveEntracte(puzzle);
    if (!sol) throw new Error('entracte');
    const cells = page.locator('.entracte-cell');
    const todo = puzzle.cells.flatMap((v, i) => (v === -1 ? [i] : []));
    const click = async (i: number) => {
      for (let c = 0; c < (sol[i] === 0 ? 1 : 2); c++) await cells.nth(i).click();
    };
    for (const i of todo.slice(0, Math.floor(todo.length / 2))) await click(i);
    await shot('jeu');
    for (const i of todo.slice(Math.floor(todo.length / 2))) await click(i);
    await shot('resolu');
  },
  async pausa({ page, shot }) {
    const sol = solvePausa(genPausa(rng('pausa'))) as number[];
    const cells = page.locator('.pausa-cell');
    const half = Math.ceil(sol.length / 2);
    for (const i of sol.slice(0, half)) for (let k = 0; k < 2; k++) await cells.nth(i).click();
    // Une croix de plus pour montrer la marque.
    const cross = await cells.evaluateAll((els) => els.findIndex((e) => !e.classList.contains('clue') && !e.classList.contains('has-piece')));
    await cells.nth(cross).click();
    await shot('jeu');
    await cells.nth(cross).click();
    await cells.nth(cross).click();
    for (const i of sol.slice(half)) for (let k = 0; k < 2; k++) await cells.nth(i).click();
    await shot('resolu');
  },
  async respire({ page, shot }) {
    const path_ = solveRespire(genRespire(rng('respire'))) as number[];
    const cells = page.locator('.respire-cell');
    const half = Math.floor(path_.length / 2);
    for (const i of path_.slice(0, half)) await cells.nth(i).click();
    await shot('jeu');
    for (const i of path_.slice(half)) await cells.nth(i).click();
    await shot('resolu');
  },
  async sidequest({ page, shot }) {
    const target = genSide(rng('sidequest')).target;
    const input = page.locator('.sq-input');
    const guesses = SOLUTIONS.filter((w) => w !== target && w[0] !== target[0]).filter((_, i) => i % 97 === 0).slice(0, 4);
    for (const g of guesses) {
      await input.fill(g);
      await input.press('Enter');
    }
    await shot('jeu');
    await input.fill(target);
    await input.press('Enter');
    await shot('resolu');
  },
  async relais({ page, shot }) {
    const p = genRelais(rng('relais'));
    const chain = relaisPath(p.start, p.end);
    const input = page.locator('#relais-input');
    for (const w of chain.slice(1, -1)) {
      await input.fill(w);
      await input.press('Enter');
    }
    await shot('jeu');
    await input.fill(p.end);
    await input.press('Enter');
    await shot('resolu');
  },
  async focus({ page, shot }) {
    const { cards } = genFocus(rng('focus'));
    const byCard = new Map<string, number[]>();
    cards.forEach((c, i) => byCard.set(c, [...(byCard.get(c) ?? []), i]));
    const pairs = [...byCard.values()];
    const btn = page.locator('.focus-card');
    for (const [a, b] of pairs.slice(0, 3)) {
      await btn.nth(a as number).click();
      await btn.nth(b as number).click();
    }
    await btn.nth((pairs[3] as number[])[0] as number).click();
    await shot('jeu');
    await btn.nth((pairs[3] as number[])[1] as number).click();
    for (const [a, b] of pairs.slice(4)) {
      await btn.nth(a as number).click();
      await btn.nth(b as number).click();
    }
    await shot('resolu');
  },
  async sprint({ page, shot }) {
    const { cards } = genSprint(rng('sprint'));
    const cols = page.locator('.sprint-col');
    const idx = (c: string) => COLUMNS.findIndex((x) => x.id === c);
    const half = Math.floor(cards.length / 2);
    for (const c of cards.slice(0, half)) await cols.nth(idx(c.column)).click();
    // Un mauvais rangement pour montrer l'état d'erreur.
    const next = cards[half] as (typeof cards)[number];
    await cols.nth((idx(next.column) + 1) % 3).click();
    await shot('jeu');
    for (const c of cards.slice(half)) await cols.nth(idx(c.column)).click();
    await shot('resolu');
  },
  async cadence({ page, shot }) {
    const puzzle = genCadence(rng('cadence'));
    const times = beatTimes(puzzle, LEAD_IN, 1);
    await expect(page.locator('.cadence-pad')).toBeVisible();
    // Taps parfaits programmés dans la page (le vrai setTimeout reste dans __st), pour garder la précision.
    await page.evaluate((ts) => {
      const w = window as unknown as { __st: typeof setTimeout };
      const pad = document.querySelector('.cadence-pad') as HTMLElement;
      const tap = () => pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      tap();
      for (const t of ts) w.__st(tap, t);
    }, times);
    await page.waitForTimeout((times[11] as number) + 100);
    await shot('jeu');
    await expect(page.locator('.cadence-pad')).toBeDisabled({ timeout: 60_000 });
    await shot('resolu');
  },
  async passerelles({ page, shot }) {
    const p = genPass(rng('passerelles'));
    const sol = solvePass(p) as number[];
    const edges = edgesOf(p);
    const isl = page.locator('.pass-island');
    const todo = edges.flatMap((e: { a: number; b: number }, k: number) => ((sol[k] as number) > 0 ? [{ e, w: sol[k] as number }] : []));
    const run = async (items: typeof todo) => {
      for (const { e, w } of items) {
        await page.keyboard.press('Escape');
        await isl.nth(e.a).click();
        for (let k = 0; k < w; k++) await isl.nth(e.b).click();
      }
    };
    const half = Math.floor(todo.length / 2);
    await run(todo.slice(0, half));
    await page.keyboard.press('Escape');
    await shot('jeu');
    await run(todo.slice(half));
    await shot('resolu');
  },
  async esquisse({ page, shot }) {
    const sol = solveEsquisse(genEsquisse(rng('esquisse'))) as number[];
    const cells = page.locator('.esquisse-cell');
    const black = sol.flatMap((v, i) => (v === 1 ? [i] : []));
    const half = Math.floor(black.length / 2);
    for (const i of black.slice(0, half)) await cells.nth(i).click();
    // Quelques croix sur des cases blanches.
    const whites = sol.flatMap((v, i) => (v === 0 ? [i] : [])).slice(0, 3);
    for (const i of whites) for (let k = 0; k < 2; k++) await cells.nth(i).click();
    await shot('jeu');
    for (const i of whites) await cells.nth(i).click();
    for (const i of black.slice(half)) await cells.nth(i).click();
    await shot('resolu');
  },
};

const IDS = Object.keys(PLAYS).filter((id) => !ONLY || ONLY.split(',').includes(id));

for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  for (const id of IDS) {
    test(`${id} ${vpName}`, async ({ browser, request }) => {
      const user = await registerUser(request, 'Alice Martin', `board-v4-${id}-${vpName}`);
      await control(request, '/agents', { tasks: [{ id: 't1', title: 'Rédiger le rapport trimestriel', progress: 0.62 }], done: [] });
      const ctx = await browser.newContext({
        baseURL: 'http://localhost:4173',
        viewport: vp.viewport,
        deviceScaleFactor: DSF,
        isMobile: vp.isMobile,
        hasTouch: vp.isMobile,
        colorScheme: 'dark',
        reducedMotion: RM ? 'reduce' : 'no-preference',
        locale: 'fr-FR',
      });
      const page = await ctx.newPage();
      // Garde la grille résolue à l'écran : le décalage avant l'écran de résultat est repoussé (le vrai setTimeout reste dans __st).
      await page.addInitScript(() => {
        const w = window as unknown as { __st: typeof setTimeout };
        const st = window.setTimeout.bind(window);
        w.__st = st;
        (window as unknown as { setTimeout: unknown }).setTimeout = (fn: TimerHandler, ms?: number, ...a: unknown[]) =>
          st(fn, ms === 600 || ms === 1500 ? 600_000 : ms, ...a);
      });
      await page.goto(`/#orqea_token=${user.token}`);
      await acceptNotice(page);
      if (id === (IDS[0] as string)) {
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(OUT, `accueil-${vpName}.png`) });
      }
      await page.getByRole('button', { name: new RegExp(id[0]!.toUpperCase() + id.slice(1)) }).first().click();
      await expect(page.getByRole('timer')).toBeVisible();
      await page.waitForTimeout(900); // lever de rideau
      const shot: Shot = async (stage) => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(stage === 'resolu' ? 900 : 500);
        await page.screenshot({ path: path.join(OUT, `${id}-${vpName}-${stage}.png`), fullPage: true });
      };
      await PLAYS[id]!({ page, shot });
      await ctx.close();
    });
  }
}
