import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

// Compte Orqea obligatoire (carte 233) : sans session, ni jeu ni API. L'appli est construite avec
// VITE_ORQEA_APP_URL=https://app.orqea.example (voir playwright.config.ts).
const GATE = 'Interlude s’ouvre depuis Orqea';
const GAME_ROUTES = ['demo', 'pausa', 'entracte', 'sidequest', 'relais', 'focus', 'respire', 'sprint', 'cadence', 'esquisse', 'passerelles'];
const DAY = new Date().toISOString().slice(0, 10);
const ID = '00000000-0000-4000-8000-000000000000';

const localKeys = (page: import('@playwright/test').Page): Promise<string[]> =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('interlude:v1:')));

test('sans session Orqea, aucun jeu ni API accessible : page Orqea', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: GATE })).toBeVisible();
  const link = page.getByRole('link', { name: 'Ouvrir Orqea' });
  await expect(link).toHaveAttribute('href', 'https://app.orqea.example/');
  await expect(page.getByRole('button', { name: /Demo|Pausa|Entracte|Sidequest|Relais|Focus|Respire|Sprint|Cadence|Esquisse|Passerelles/ })).toHaveCount(0);
  await expect(page.getByRole('timer')).toHaveCount(0);

  for (const route of [...GAME_ROUTES.map((g) => `/#/${g}`), '/#/equipe', '/#/defi/abc']) {
    await page.goto(route);
    await page.reload();
    await expect(page.getByRole('heading', { name: GATE }), route).toBeVisible();
    await expect(page.getByRole('button', { name: /Demo|Pausa|Sprint/ }), route).toHaveCount(0);
  }
  // Aucune progression locale n'a été écrite.
  expect(await localKeys(page)).toEqual([]);
});

test('présentation publique : contenu, 10 jeux listés, aucun jeu jouable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Détendez-vous pendant que vos agents traitent vos tâches.')).toBeVisible();
  await expect(page.getByText(/2 à 5 minutes/)).toBeVisible();
  const items = page.locator('li.presentation-game');
  await expect(items).toHaveCount(10);
  for (const name of ['Pausa', 'Respire', 'Entracte', 'Sidequest', 'Sprint', 'Relais', 'Focus', 'Cadence', 'Esquisse', 'Passerelles']) {
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'Demo', level: 3 })).toHaveCount(0);
  await expect(items.first().locator('svg')).toBeVisible();
  // Rien de jouable : pas de bouton, de canvas, de chrono ni de champ de saisie dans la page.
  await expect(page.locator('main button, main canvas, main input, main [role="timer"]')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Informations légales' }).getByRole('link')).toHaveCount(3);
  // Clavier : « Ouvrir Orqea » est atteignable à la tabulation, avant les jeux et le pied de page.
  const cta = page.getByRole('link', { name: 'Ouvrir Orqea' });
  for (let i = 0; i < 4 && !(await cta.evaluate((a) => a === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Ouvrir Orqea' })).toBeFocused();
  expect(await localKeys(page)).toEqual([]);
});

test('présentation publique à 360 px : pas de défilement horizontal, CTA visible', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.locator('li.presentation-game')).toHaveCount(10);
  await expect(page.getByRole('link', { name: 'Ouvrir Orqea' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('sans cookie, chaque route de l’API répond 401 (sauf /health et POST /api/session)', async ({ request }) => {
  const h = { 'X-Interlude': '1' };
  const routes: [string, string][] = [
    ['GET', '/api/me'],
    ['DELETE', '/api/me'],
    ['GET', '/api/me/export'],
    ['POST', '/api/results'],
    ['GET', `/api/leaderboard?game=pausa&date=${DAY}`],
    ['GET', '/api/streaks'],
    ['GET', '/api/feed'],
    ['POST', '/api/feed'],
    ['GET', '/api/challenges'],
    ['POST', '/api/challenges'],
    ['POST', `/api/challenges/${ID}/start`],
    ['POST', `/api/challenges/${ID}/respond`],
    ['GET', '/api/agents'],
    ...GAME_ROUTES.map((g): [string, string] => ['POST', `/api/puzzles/${g}/start`]),
    ['GET', '/api/inconnu'],
  ];
  for (const [method, path] of routes) {
    const res = await request.fetch(path, { method, headers: h, ...(method === 'POST' ? { data: {} } : {}) });
    expect(res.status(), `${method} ${path}`).toBe(401);
  }
  expect((await request.get('/health')).status()).toBe(200);
  expect((await request.post('/api/session', { headers: h, data: { orqeaToken: 'jeton-inconnu' } })).status()).toBe(401);
});

test('session expirée (401) : même page Orqea', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('button', { name: /Demo/ })).toBeVisible();
  // La session serveur disparaît (expiration ou révocation) : le prochain appel API répond 401.
  await page.request.delete('/api/session', { headers: { 'X-Interlude': '1' } });
  await page.getByRole('link', { name: 'Équipe' }).click();
  await expect(page.getByRole('heading', { name: GATE })).toBeVisible();
  await expect(page.getByText(/Connecté via Orqea/)).toBeHidden();
  await expect(page.getByRole('button', { name: /Demo/ })).toHaveCount(0);
});

test('les pages légales restent publiques, sans mode invité', async ({ page }) => {
  await page.goto('/#/confidentialite');
  await expect(page.getByRole('heading', { name: 'Confidentialité', level: 1 })).toBeVisible();
  await expect(page.locator('article')).not.toContainText('Sans connexion Orqea, Interlude enregistre');
  await expect(page.locator('article')).toContainText('compte Orqea');
  await page.goto('/#/mentions-legales');
  await expect(page.getByRole('heading', { name: 'Mentions légales', level: 1 })).toBeVisible();
  expect(await localKeys(page)).toEqual([]);
});
