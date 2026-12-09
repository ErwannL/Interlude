import { expect, test, type Page } from '@playwright/test';
import { login } from './orqea-login';

async function playDemoToVictory(page: Page): Promise<void> {
  for (let n = 1; n <= 9; n++) {
    const cell = page.getByRole('button', { name: String(n), exact: true });
    if (await cell.isEnabled()) await cell.click();
    if (await page.getByText('Bravo !').first().isVisible()) break;
  }
}

/** Joue Demo jusqu'à la victoire (résultat vérifié par le serveur), puis affiche l'écran de résultat. */
async function playSolvedDemo(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Demo/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await playDemoToVictory(page);
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
}

test('un résultat soumis apparaît dans le classement du jour et dans l’espace d’équipe', async ({ page }) => {
  await login(page, { name: 'Léa Social' });
  await playSolvedDemo(page);
  const block = page.locator('.social-block');
  await expect(block.getByRole('listitem').first()).toContainText('Léa Social');
  await expect(block.getByRole('listitem').first()).toContainText('(vous)');

  await page.getByRole('button', { name: 'Partager dans l’espace d’équipe' }).click();
  await expect(page.getByText('publié dans l’espace d’équipe')).toBeVisible();

  await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
  await page.getByRole('link', { name: 'Équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Équipe', level: 1 })).toBeVisible();
  await expect(page.locator('.feed')).toContainText('Interlude');
  await expect(page.locator('main')).toContainText('Léa Social');
});

test('le nom vient d’Orqea : champ en lecture seule, aucun pseudonyme local', async ({ page }) => {
  await login(page, { name: 'Léa Social' });
  await page.getByRole('link', { name: 'Équipe' }).click();
  const name = page.getByLabel('Nom', { exact: true });
  await expect(name).toHaveValue('Léa Social');
  await expect(name).toHaveJSProperty('readOnly', true);
  await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /player|team:/.test(k)))).toEqual([]);
  await expect(page.locator('main')).not.toContainText(/Joueur-/);
});

test('lien de défi : destinataire ayant déjà joué, verdict immédiat', async ({ page, browser, baseURL }) => {
  const author = await login(page, { name: 'Ana Social' });
  await playSolvedDemo(page);
  await page.getByRole('button', { name: 'Défier un membre' }).click();
  await page.getByRole('button', { name: 'Créer le défi' }).click();
  const link = await page.getByLabel('Lien du défi').inputValue();
  expect(link).toContain('#/defi/');

  const other = await browser.newContext({ baseURL: baseURL ?? 'http://localhost:4173' });
  const recipient = await other.newPage();
  await login(recipient, { name: 'Ben Social', boardId: author.boardId });
  await playSolvedDemo(recipient);
  await recipient.goto(link);
  await recipient.reload();
  await expect(recipient.getByRole('status').filter({ hasText: /Gagné|Perdu|Égalité/ })).toBeVisible();
  await other.close();
});

test('lien de défi malformé : message d’erreur, rien ne casse', async ({ page }) => {
  await login(page);
  await page.goto('/#/defi/not-a-valid-code!');
  await expect(page.getByRole('alert')).toContainText('invalide');
  await page.goto('/#/defi/' + 'A'.repeat(5000));
  await expect(page.getByRole('alert')).toContainText('invalide');
});

test('se déconnecter efface les clés locales interlude:v1:* et ramène à la page Orqea', async ({ page }) => {
  await login(page);
  await playSolvedDemo(page);
  await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
  await page.getByRole('link', { name: 'Équipe' }).click();
  const before = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('interlude:v1:')).length);
  expect(before).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  const after = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('interlude:v1:')).length);
  expect(after).toBe(0);
  expect((await page.request.get('/api/me')).status()).toBe(401);
});

test('un autre compte sur le même navigateur n’hérite pas de la progression locale', async ({ page }) => {
  await login(page, { name: 'Premier' });
  await playSolvedDemo(page);
  await page.request.delete('/api/session', { headers: { 'X-Interlude': '1' } });
  // Orqea rouvre Interlude par un chargement complet (nouvelle URL à jeton).
  await page.goto('about:blank');
  await login(page, { name: 'Second' });
  await expect(page.getByRole('button', { name: /Demo/ })).not.toContainText('✓');
});
