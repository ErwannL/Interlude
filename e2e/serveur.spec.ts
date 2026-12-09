import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// Le vrai serveur Interlude tourne sur 4173 (baseURL) et appelle le faux Orqea (4177).
// Le faux Orqea est piloté par HTTP sur 4178 (voir e2e/fake-orqea-server.mjs).
const CONTROL = 'http://127.0.0.1:4178';

let counter = 0;
function unique(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter}${Math.random().toString(36).slice(2, 6)}`;
}

async function control(request: APIRequestContext, path: string, body: unknown): Promise<void> {
  const res = await request.post(`${CONTROL}${path}`, { data: body });
  expect(res.ok()).toBe(true);
}

/** Enregistre un utilisateur auprès du faux Orqea et renvoie son jeton. */
async function registerUser(
  request: APIRequestContext,
  displayName: string,
  sharedBoardId?: string,
): Promise<{ token: string; userId: string; boardId: string }> {
  const id = unique();
  const token = `tok-${id}`;
  const userId = `user-${id}`;
  const boardId = sharedBoardId ?? `board-${id}`;
  await control(request, '/users', {
    token,
    who: { user: { id: userId, displayName }, board: { id: boardId, name: 'Équipe e2e' } },
  });
  return { token, userId, boardId };
}

async function playDemoToVictory(page: Page): Promise<void> {
  for (let n = 1; n <= 9; n++) {
    const cell = page.getByRole('button', { name: String(n), exact: true });
    if (await cell.isEnabled()) await cell.click();
    if (await page.getByText('Bravo !').first().isVisible()) break;
  }
}

// L'état des agents du faux Orqea est global : ces parcours s'exécutent à la suite.
test.describe.configure({ mode: 'serial' });

test('lancement d’un jeu sans nouvelle connexion (jeton dans le fragment, serveur réel)', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Alice Martin');
  await control(request, '/agents', { tasks: [{ id: 'a1', title: 'Rédiger le rapport', progress: 0.4 }], done: [] });

  await page.goto(`/#orqea_token=${token}`);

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
  await page.getByRole('button', { name: /Demo/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await playDemoToVictory(page);
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  const entry = page.locator('.social-block').getByRole('listitem').first();
  await expect(entry).toContainText('Alice Martin');
  await expect(entry).toContainText('(vous)');

  // Le classement vient bien du serveur (et non du stockage local).
  const day = new Date().toISOString().slice(0, 10);
  const board = await page.request.get(`/api/leaderboard?game=demo&date=${day}`);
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
  await expect(page.getByText('Connecté via Orqea : Bob Durand')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('Connecté via Orqea : Bob Durand')).toBeVisible();
});

test('jeton invalide : mode invité, jeu entièrement jouable', async ({ page }) => {
  await page.goto('/#orqea_token=jeton-refuse');
  await expect(page.getByRole('heading', { name: 'Interlude' })).toBeVisible();
  await expect.poll(() => page.url()).not.toContain('orqea_token');
  await expect(page.getByText(/Connecté via Orqea/)).toBeHidden();
  await expect(page.getByRole('complementary')).toBeHidden();

  await page.getByRole('button', { name: /Demo/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await playDemoToVictory(page);
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await expect(page.locator('.social-block').getByRole('listitem').first()).toContainText('(vous)');
  const res = await page.request.get('/api/me');
  expect(res.status()).toBe(401);
});

test('le reste du fragment (route) est conservé quand le jeton est retiré', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Chloé Petit');
  await page.goto(`/#/equipe&orqea_token=${token}`);
  await expect(page.getByText('Connecté via Orqea : Chloé Petit')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#/equipe');
  await expect(page.getByRole('heading', { name: 'Équipe', level: 1 })).toBeVisible();
});

test('RGPD connecté : export serveur, puis suppression du compte', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Dana Roche');
  await page.goto(`/#orqea_token=${token}`);
  await expect(page.getByText('Connecté via Orqea : Dana Roche')).toBeVisible();
  await page.getByRole('link', { name: 'Équipe' }).click();
  await expect(page.getByLabel('Pseudonyme')).toHaveValue('Dana Roche');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Exporter mes données du serveur/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^interlude-serveur-.*\.json$/);

  await page.getByRole('button', { name: 'Supprimer mon compte Interlude' }).click();
  await page.getByRole('button', { name: 'Confirmer la suppression' }).click();
  await expect(page.getByRole('heading', { name: 'Interlude' })).toBeVisible();
  await expect(page.getByText(/Connecté via Orqea/)).toBeHidden();
  expect((await page.request.get('/api/me')).status()).toBe(401);
});

test('défis paginés : 20 affichés, « Voir plus » charge la suite (serveur réel)', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Eli Vasseur');
  await page.goto(`/#orqea_token=${token}`);
  await expect(page.getByRole('heading', { name: 'Interlude' }).first()).toBeVisible();
  const date = new Date().toISOString().slice(0, 10);
  // Un défi a pour cible le résultat vérifié de son auteur : une partie de Demo jouée d'abord.
  await page.getByRole('button', { name: /Demo/ }).click();
  await playDemoToVictory(page);
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await expect
    .poll(async () => JSON.stringify(await (await page.request.get(`/api/leaderboard?game=demo&date=${date}`)).json()))
    .toContain('Eli Vasseur');
  for (let i = 0; i < 25; i++) {
    const r = await page.request.post('/api/challenges', {
      headers: { 'X-Interlude': '1' },
      data: { gameId: 'demo', date },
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
  const first = await registerUser(request, 'Ana Defi');
  const second = await registerUser(request, 'Ben Defi', first.boardId);
  await page.goto(`/#orqea_token=${first.token}`);
  await page.getByRole('button', { name: /Demo/ }).click();
  await playDemoToVictory(page);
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
  await expect(recipient.getByText('Connecté via Orqea : Ben Defi')).toBeVisible();
  await recipient.goto(link);
  await recipient.reload();
  await expect(recipient.getByText(/vous défie à Demo/)).toBeVisible();
  await recipient.getByRole('button', { name: 'Relever le défi' }).click();
  await playDemoToVictory(recipient);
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
  await expect(page.getByText('Connecté via Orqea : Bob Durand')).toBeVisible();
  await page.getByRole('button', { name: /Demo/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await playDemoToVictory(page);
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();

  await expect(page.getByRole('alert').filter({ hasText: 'Le puzzle du jour a changé' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Charger le nouveau puzzle' })).toBeVisible();
  expect(posts).toBe(1);
  await expect(page.getByText('Classement indisponible.')).toHaveCount(0);
});
