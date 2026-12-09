import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

// Compte Orqea obligatoire (carte 233) : sans session, ni jeu ni API. L'appli est construite avec
// VITE_ORQEA_APP_URL=https://app.orqea.example (voir playwright.config.ts).
const GATE = 'Interlude s’ouvre depuis Orqea';
const GAME_ROUTES = ['pausa', 'entracte', 'sidequest', 'relais', 'focus', 'respire', 'sprint', 'cadence', 'esquisse', 'passerelles'];
const DAY = new Date().toISOString().slice(0, 10);
const ID = '00000000-0000-4000-8000-000000000000';

const localKeys = (page: import('@playwright/test').Page): Promise<string[]> =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('interlude:v1:')));

test('sans session, aucune autre page ne répond et l’écran ne présente pas les jeux', async ({ page, request }) => {
  const GAME_NAMES = /Pausa|Respire|Entracte|Sidequest|Sprint|Relais|Focus|Cadence|Esquisse|Passerelles/;
  await page.goto('/');
  await expect(page.getByRole('heading', { name: GATE, level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ouvrir Orqea' })).toHaveAttribute('href', 'https://app.orqea.example/');
  const legal = page.getByRole('navigation', { name: 'Informations légales' });
  await expect(legal.getByRole('link', { name: 'Mentions légales' })).toBeVisible();
  await expect(legal.getByRole('link', { name: 'Confidentialité' })).toBeVisible();
  // Aucune présentation : ni nom de jeu, ni principe, ni bouton, canvas, chrono, liste de jeux.
  expect(await page.locator('body').innerText()).not.toMatch(GAME_NAMES);
  await expect(page.getByText(/2 à 5 minutes/)).toHaveCount(0);
  await expect(page.locator('main button, main canvas, main input, main [role="timer"], li.presentation-game, svg')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');

  // Chaque autre URL (jeux, ressources du build, hasard) ne renvoie que l'écran (200 sur /, 401 ailleurs), jamais le front.
  const paths = [
    '/',
    '/index.html',
    ...GAME_ROUTES.map((g) => `/${g}`),
    ...GAME_ROUTES.map((g) => `/jeux/${g}`),
    '/equipe',
    '/assets/index.js',
    '/assets/index.css',
    '/favicon.svg',
    '/src/main.ts',
    `/inconnu-${Math.random().toString(36).slice(2)}`,
  ];
  for (const p of paths) {
    const res = await request.get(p, { headers: { 'Accept-Language': 'fr-FR' } });
    expect(res.status(), p).toBe(p === '/' ? 200 : 401);
    const body = await res.text();
    expect(body, p).toContain(GATE);
    expect(body, p).not.toMatch(GAME_NAMES);
    expect(body, p).not.toContain('<script type="module"');
    expect(res.headers()['x-robots-tag'], p).toBe('noindex, nofollow');
  }
  // Même avec un fragment de route de jeu : on reste sur l'écran, sans progression locale.
  for (const route of [...GAME_ROUTES.map((g) => `/#/${g}`), '/#/equipe', '/#/defi/abc']) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: GATE }), route).toBeVisible();
    await expect(page.getByRole('button', { name: GAME_NAMES }), route).toHaveCount(0);
  }
  expect(await localKeys(page)).toEqual([]);
});

test('robots.txt interdit toute indexation, noindex partout', async ({ request }) => {
  const r = await request.get('/robots.txt');
  expect(r.status()).toBe(200);
  expect(await r.text()).toBe('User-agent: *\nDisallow: /\n');
  expect((await request.get('/health')).headers()['x-robots-tag']).toBe('noindex, nofollow');
});

test('écran sans session à 360 px : pas de défilement horizontal, bouton visible', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Ouvrir Orqea' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // Clavier : « Ouvrir Orqea » est le premier élément atteignable.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Ouvrir Orqea' })).toBeFocused();
});

test('jeton invalide dans le fragment : message, fragment effacé, on reste sur l’écran', async ({ page }) => {
  await page.goto('/#orqea_token=jeton-inconnu');
  await expect(page.getByRole('status')).toContainText('rouvrez Interlude depuis Orqea');
  expect(page.url()).not.toContain('orqea_token');
  await expect(page.getByRole('heading', { name: GATE })).toBeVisible();
});

test('jeton valide : le script de l’écran échange le jeton, recharge, et le front se charge', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('heading', { name: 'Interlude', level: 1 })).toBeVisible();
  // Présentation et jeux visibles seulement avec la session.
  await page.getByText('À propos d’Interlude').click();
  await expect(page.locator('li.presentation-game')).toHaveCount(10);
  await expect(page.locator('.presentation').getByText(/2 à 5 minutes/)).toBeVisible();
  // Avec la session, les ressources du build sont servies.
  const res = await page.request.get('/index.html');
  expect(res.status()).toBe(200);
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
  await expect(page.getByRole('button', { name: /Entracte/ })).toBeVisible();
  // La session serveur disparaît (expiration ou révocation) : le prochain appel API répond 401.
  await page.request.delete('/api/session', { headers: { 'X-Interlude': '1' } });
  await page.getByRole('link', { name: 'Équipe' }).click();
  await expect(page.getByRole('heading', { name: GATE })).toBeVisible();
  await expect(page.getByText(/Connecté via Orqea/)).toBeHidden();
  await expect(page.getByRole('button', { name: /Entracte/ })).toHaveCount(0);
});

test('les pages légales restent lisibles sans session, sans mode invité', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Informations légales' }).getByRole('link', { name: 'Confidentialité' }).click();
  await expect(page).toHaveURL(/\/confidentialite$/);
  await expect(page.getByRole('heading', { name: 'Confidentialité', level: 1 })).toBeVisible();
  await expect(page.locator('article')).not.toContainText('Sans connexion Orqea, Interlude enregistre');
  await expect(page.locator('article')).toContainText('compte Orqea');
  // Ancien lien en fragment : redirigé vers la page légale.
  await page.goto('/#/mentions-legales');
  await expect(page).toHaveURL(/\/mentions-legales$/);
  await expect(page.getByRole('heading', { name: 'Mentions légales', level: 1 })).toBeVisible();
  expect(await localKeys(page)).toEqual([]);
});
