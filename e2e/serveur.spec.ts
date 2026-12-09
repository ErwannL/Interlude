import { expect, test, type Page } from '@playwright/test';
import { audit, THEMES, lightInit } from './axe';
import { acceptNotice, control, registerUser } from './orqea-login';
import { playEntracteToVictory } from './play-entracte';

// Le vrai serveur Interlude tourne sur 4173 (baseURL) et appelle le faux Orqea (4177), piloté par HTTP sur 4178.

// L'état des agents du faux Orqea est global : ces parcours s'exécutent à la suite.
test.describe.configure({ mode: 'serial' });

test('lancement d’un jeu sans nouvelle connexion (jeton dans le fragment, serveur réel)', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Alice Martin');
  await control(request, '/agents', { tasks: [{ id: 'a1', title: 'Rédiger le rapport', progress: 0.4 }], done: [] });

  await page.goto(`/#orqea_token=${token}`);
  await acceptNotice(page);

  // Le jeton disparaît de l'URL et n'est stocké nulle part.
  await expect(page.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();
  expect(page.url()).not.toContain('orqea_token');
  expect(page.url()).not.toContain(token);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain(token);

  // Overlay de progression alimenté par /api/agents.
  const overlay = page.getByRole('complementary', { name: /agents Orqea/i });
  await expect(overlay.getByText('Rédiger le rapport')).toBeVisible();

  // Un jeu se lance sans écran de connexion, puis le résultat part au serveur.
  await page.getByRole('button', { name: /Entracte/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await playEntracteToVictory(page, { open: false });
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  const entry = page.locator('.social-block').getByRole('listitem').first();
  await expect(entry).toContainText('Alice Martin');
  await expect(entry).toContainText('(vous)');

  // Le classement vient bien du serveur (et non du stockage local).
  const day = new Date().toISOString().slice(0, 10);
  const board = await page.request.get(`/api/leaderboard?game=entracte&date=${day}`);
  expect(board.ok()).toBe(true);
  expect(JSON.stringify(await board.json())).toContain('Alice Martin');
  const localBoards = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(':team:results:')));
  expect(localBoards).toEqual([]);

  // Notification : la tâche passe dans `done`, un seul toast malgré les relevés suivants.
  await control(request, '/agents', {
    tasks: [],
    done: [{ taskId: 'a1', title: 'Rédiger le rapport', at: new Date().toISOString() }],
  });
  const toast = page.locator('.orqea-toast', { hasText: 'Tâche terminée : Rédiger le rapport' });
  await expect(toast).toHaveCount(1);
  await page.waitForTimeout(2500);
  await expect(page.locator('.orqea-toast')).toHaveCount(1);
});

test('rechargement sans jeton : la session est restaurée par le cookie', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Bob Durand');
  await page.goto(`/#orqea_token=${token}`);
  await acceptNotice(page);
  await expect(page.getByText('Connecté via Orqea : Bob Durand')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('Connecté via Orqea : Bob Durand')).toBeVisible();
});

test('jeton invalide : page « Interlude s’ouvre depuis Orqea », aucun jeu ni progression locale', async ({ page }) => {
  await page.goto('/#orqea_token=jeton-refuse');
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  await expect.poll(() => page.url()).not.toContain('orqea_token');
  await expect(page.getByText(/Connecté via Orqea/)).toBeHidden();
  await expect(page.getByRole('complementary')).toBeHidden();
  await expect(page.getByRole('button', { name: /Entracte/ })).toHaveCount(0);
  expect((await page.request.get('/api/me')).status()).toBe(401);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('interlude:v1:')))).toEqual([]);
});

test('le reste du fragment (route) est conservé quand le jeton est retiré', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Chloé Petit');
  await page.goto(`/#/equipe&orqea_token=${token}`);
  await acceptNotice(page);
  await expect(page.getByText('Connecté via Orqea : Chloé Petit')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#/equipe');
  await expect(page.getByRole('heading', { name: 'Équipe', level: 1 })).toBeVisible();
});

test('RGPD connecté : export serveur, puis suppression du compte', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Dana Roche');
  await page.goto(`/#orqea_token=${token}`);
  await acceptNotice(page);
  await expect(page.getByText('Connecté via Orqea : Dana Roche')).toBeVisible();
  await page.getByRole('link', { name: 'Équipe' }).click();
  await expect(page.getByLabel('Nom', { exact: true })).toHaveValue('Dana Roche');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Exporter mes données du serveur/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^interlude-serveur-.*\.json$/);

  await page.getByRole('button', { name: 'Supprimer mon compte Interlude' }).click();
  await page.getByRole('button', { name: 'Confirmer la suppression' }).click();
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  await expect(page.getByText(/Connecté via Orqea/)).toBeHidden();
  expect((await page.request.get('/api/me')).status()).toBe(401);
});

test('défis paginés : 20 affichés, « Voir plus » charge la suite (serveur réel)', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Eli Vasseur');
  await page.goto(`/#orqea_token=${token}`);
  await acceptNotice(page);
  await expect(page.getByRole('heading', { name: 'Interlude' }).first()).toBeVisible();
  const date = new Date().toISOString().slice(0, 10);
  // Un défi a pour cible le résultat vérifié de son auteur : une partie d'Entracte jouée d'abord.
  await page.getByRole('button', { name: /Entracte/ }).click();
  await playEntracteToVictory(page, { open: false });
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await expect
    .poll(async () => JSON.stringify(await (await page.request.get(`/api/leaderboard?game=entracte&date=${date}`)).json()))
    .toContain('Eli Vasseur');
  for (let i = 0; i < 25; i++) {
    const r = await page.request.post('/api/challenges', {
      headers: { 'X-Interlude': '1' },
      data: { gameId: 'entracte', date },
    });
    expect(r.status()).toBe(201);
  }
  await page.goto('/#/equipe');
  const items = page.locator('.challenges > li');
  await expect(items).toHaveCount(20);
  const more = page.getByRole('button', { name: 'Voir plus' });
  await more.click();
  await expect(items).toHaveCount(25);
  await expect(more).toBeHidden();
});

test('défi connecté : départ et solution rejoués par le serveur, temps mesuré côté serveur', async ({ page, browser, baseURL, request }) => {
  test.setTimeout(90_000); // deux parties d'Entracte, chacune après le plancher de 10 s du serveur
  const first = await registerUser(request, 'Ana Defi');
  const second = await registerUser(request, 'Ben Defi', first.boardId);
  await page.goto(`/#orqea_token=${first.token}`);
  await acceptNotice(page);
  await page.getByRole('button', { name: /Entracte/ }).click();
  await playEntracteToVictory(page, { open: false });
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await page.getByRole('button', { name: 'Défier un membre' }).click();
  await page.getByRole('button', { name: 'Créer le défi' }).click();
  const link = await page.getByLabel('Lien du défi').inputValue();
  expect(link).toContain('#/defi/');

  const other = await browser.newContext({ baseURL: baseURL ?? 'http://localhost:4173' });
  const recipient = await other.newPage();
  const starts: string[] = [];
  recipient.on('request', (r) => {
    if (/\/api\/challenges\/[^/]+\/start$/.test(r.url())) starts.push(r.url());
  });
  await recipient.goto(`/#orqea_token=${second.token}`);
  await acceptNotice(recipient);
  await expect(recipient.getByText('Connecté via Orqea : Ben Defi')).toBeVisible();
  await recipient.goto(link);
  await recipient.reload();
  await expect(recipient.getByText(/vous défie à Entracte/)).toBeVisible();
  await recipient.getByRole('button', { name: 'Relever le défi' }).click();
  await playEntracteToVictory(recipient, { open: false, challenge: true });
  await expect(recipient.getByRole('status').filter({ hasText: /Gagné|Perdu|Égalité/ })).toBeVisible();
  expect(starts).toHaveLength(1);
  await recipient.goto('/#/equipe');
  await expect(recipient.locator('.challenges')).toContainText(/gagné|perdu|égalité/);
  await other.close();
});

test('mode connecté : refus serveur 422 no_start affiche l’alerte et le bouton de rechargement', async ({
  page,
  request,
}) => {
  const { token } = await registerUser(request, 'Bob Durand');
  await control(request, '/agents', { tasks: [], done: [] });
  let posts = 0;
  await page.route('**/api/results', async (route) => {
    posts += 1;
    await route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'no_start' }),
    });
  });

  await page.goto(`/#orqea_token=${token}`);
  await acceptNotice(page);
  await expect(page.getByText('Connecté via Orqea : Bob Durand')).toBeVisible();
  await page.getByRole('button', { name: /Entracte/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await playEntracteToVictory(page, { open: false });
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();

  await expect(page.getByRole('alert').filter({ hasText: 'Le puzzle du jour a changé' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Charger le nouveau puzzle' })).toBeVisible();
  expect(posts).toBe(1);
  await expect(page.getByText('Classement indisponible.')).toHaveCount(0);
});

// --- Carte 275 : overlay des agents et toasts, à 360 px et en grand écran ---------------------------------------------

const TASKS = [
  { id: 'm1', title: 'Rédiger le rapport', progress: 0.4 },
  { id: 'm2', title: 'Trier les tickets', progress: 0.75 },
];

for (const theme of THEMES) {
  test(`overlay des agents, toasts et jeu : axe ${theme}, 360 px puis 1280 px`, async ({ page, request }) => {
    test.setTimeout(120_000);
    if (theme === 'light') await page.context().addInitScript(lightInit);
    await page.setViewportSize({ width: 360, height: 640 });
    const { token } = await registerUser(request, 'Camille Mobile');
    await control(request, '/agents', { tasks: TASKS, done: [] });
    await page.goto(`/#orqea_token=${token}`);
    await acceptNotice(page);
    const overlay = page.getByRole('complementary', { name: /agents Orqea/i });
    await expect(overlay).toBeVisible();
    const toggle = overlay.getByRole('button', { name: 'Agents Orqea' });
    // Petit écran : panneau replié (compact), le résumé reste visible.
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(overlay.getByText('2 tâches en cours')).toBeVisible();
    await expect(overlay.getByText('Rédiger le rapport')).toBeHidden();
    await audit(page, 'accueil, overlay replié (360 px)');
    await toggle.click();
    await expect(overlay.getByText('Rédiger le rapport')).toBeVisible();
    await audit(page, 'accueil, overlay déplié (360 px)');

    // Toast de fin de tâche : audité tant qu'il est affiché.
    await control(request, '/agents', { tasks: [TASKS[1]], done: [{ taskId: 'm1', title: 'Rédiger le rapport', at: new Date().toISOString() }] });
    await expect(page.locator('.orqea-toast')).toHaveCount(1);
    await audit(page, 'toast de fin de tâche (360 px)');

    await page.setViewportSize({ width: 1280, height: 800 });
    await audit(page, 'accueil, overlay déplié (1280 px)');
    await page.getByRole('button', { name: /Pausa/ }).click();
    await audit(page, 'jeu avec overlay (1280 px)');
    await control(request, '/agents', { tasks: [], done: [] });
  });
}

test('360 px : l’overlay des agents ne recouvre jamais la zone de jeu, partie d’Entracte aux vrais clics', async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 360, height: 640 });
  const { token } = await registerUser(request, 'Camille Mobile');
  await control(request, '/agents', { tasks: TASKS, done: [] });
  await page.goto(`/#orqea_token=${token}`);
  await acceptNotice(page);
  const overlay = page.getByRole('complementary', { name: /agents Orqea/i });
  await expect(overlay.getByText('2 tâches en cours')).toBeVisible();
  // Déplié : le cas le plus encombrant.
  await overlay.getByRole('button', { name: 'Agents Orqea' }).click();
  await expect(overlay.getByText('Rédiger le rapport')).toBeVisible();

  await page.getByRole('button', { name: /Entracte/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  const stage = page.locator('.stage');
  await expect(page.locator('.entracte-cell').first()).toBeVisible();

  // Aucune intersection entre la grille et le panneau, ni verticalement ni sous la grille.
  const box = async (loc: ReturnType<Page['locator']>) => (await loc.boundingBox())!;
  const grid = await box(page.locator('.entracte-grid'));
  const panel = await box(overlay);
  const stageBox = await box(stage);
  const overlaps = grid.x < panel.x + panel.width && panel.x < grid.x + grid.width && grid.y < panel.y + panel.height && panel.y < grid.y + grid.height;
  expect(overlaps, 'le panneau recouvre la grille').toBe(false);
  expect(panel.y).toBeGreaterThanOrEqual(stageBox.y + stageBox.height - 1);
  // La dernière case de la grille reçoit réellement le clic (aucun élément ne l'intercepte).
  const last = page.locator('.entracte-cell').last();
  await last.scrollIntoViewIfNeeded();
  const lastBox = await box(last);
  const topmost = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.entracte-cell') !== null, { x: lastBox.x + lastBox.width / 2, y: lastBox.y + lastBox.height / 2 });
  expect(topmost, 'une case est interceptée par un autre élément').toBe(true);

  // Partie complète avec de vrais clics (pas de dispatchEvent) ; un toast s'affiche pendant la partie sans la gêner.
  await control(request, '/agents', { tasks: [TASKS[1]], done: [{ taskId: 'm1', title: 'Rédiger le rapport', at: new Date().toISOString() }] });
  await playEntracteToVictory(page, { open: false });
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await control(request, '/agents', { tasks: [], done: [] });
});
