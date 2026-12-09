// Captures de la direction « Entracte » (npm run build puis : npx playwright test --config demo/v3.config.ts).
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { MIN_SOLVE_MS } from '../server/src/verify';
import { acceptNotice, control, registerUser } from '../e2e/orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { generate, solveOne } from '../src/games/entracte';

const OUT = process.env['V3_OUT'] ?? path.resolve(import.meta.dirname, 'out/v3');

test('captures v3', async ({ browser, request }) => {
  const user = await registerUser(request, 'Alice Martin', 'board-v3');
  await control(request, '/agents', {
    tasks: [
      { id: 't1', title: 'Rédiger le rapport trimestriel', progress: 0.62 },
      { id: 't2', title: 'Trier les tickets entrants', progress: 0.25 },
    ],
    done: [],
  });
  const ctx = await browser.newContext({
    baseURL: 'http://localhost:4173',
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
    locale: 'fr-FR',
  });
  const page = await ctx.newPage();
  await page.goto(`/#orqea_token=${user.token}`);
  await expect(page.getByRole('button', { name: 'J’accepte' })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, '00-notice.png') });
  await acceptNotice(page);
  await expect(page.getByRole('button', { name: /Pausa/ })).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, '01-accueil.png') });
  await page.screenshot({ path: path.join(OUT, '01b-accueil-complet.png'), fullPage: true });

  const opened = Date.now();
  await page.getByRole('button', { name: /Entracte/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  const puzzle = generate(createRng(dailySeed('entracte', dayKey())));
  const sol = solveOne(puzzle);
  if (!sol) throw new Error('aucune solution');
  const cells = page.locator('.entracte-cell');
  await expect(cells).toHaveCount(puzzle.size * puzzle.size);
  const todo = puzzle.cells.flatMap((v, i) => (v === -1 ? [i] : []));
  const click = async (i: number): Promise<void> => {
    for (let c = 0; c < (sol[i] === 0 ? 1 : 2); c++) await cells.nth(i).click();
  };
  for (const i of todo.slice(0, Math.floor(todo.length / 2))) await click(i);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, '02-jeu.png') });
  const left = opened + MIN_SOLVE_MS.entracte + 2_000 - Date.now();
  if (left > 0) await page.waitForTimeout(left);
  for (const i of todo.slice(Math.floor(todo.length / 2))) await click(i);
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.social-block').getByRole('listitem').first()).toBeVisible({ timeout: 20_000 });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, '03-resultat.png') });
  await page.goto('/#/equipe');
  await expect(page.getByRole('heading', { name: 'Équipe', level: 1 })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, '04-equipe.png'), fullPage: true });

  const m = await browser.newContext({
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark',
    locale: 'fr-FR',
    storageState: await ctx.storageState(),
  });
  const p = await m.newPage();
  await p.goto('/');
  await expect(p.getByRole('button', { name: /Entracte/ })).toBeVisible();
  await p.waitForTimeout(1200);
  await p.screenshot({ path: path.join(OUT, '05-mobile-accueil.png') });
  await p.screenshot({ path: path.join(OUT, '05b-mobile-accueil-complet.png'), fullPage: true });
  await ctx.close();
  await m.close();
});
