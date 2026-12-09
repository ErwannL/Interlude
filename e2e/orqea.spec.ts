import { expect, test } from '@playwright/test';
import { acceptNotice, registerUser } from './orqea-login';

// Build « iframe » d'Interlude : http://localhost:4176 (API proxifiée vers le vrai serveur, voir vite.config.ts).
// Hôte Orqea simulé : http://localhost:4174 (autorisé) ; http://localhost:4175 (non autorisé).
// Le jeton envoyé par l'hôte est échangé contre une session serveur : sans elle, aucun jeu.
const HOST = 'http://localhost:4174/orqea-host.html';
const EVIL_HOST = 'http://localhost:4175/orqea-host.html';

test('lancement d’un jeu sans nouvelle connexion (jeton postMessage échangé contre une session)', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Alice Martin');
  await page.goto(`${HOST}?token=${token}`);
  const app = page.frameLocator('#interlude');

  await acceptNotice(app);
  await expect(app.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();

  // Un jeu se lance dans l'iframe sans écran de connexion.
  await app.getByRole('button', { name: /Entracte/ }).click();
  await expect(app.getByRole('timer')).toBeVisible();

  // Overlay de progression (poussée par l'hôte une fois connecté).
  await page.getByRole('button', { name: 'Envoyer progression' }).click();
  const overlay = app.getByRole('complementary', { name: /agents Orqea/i });
  await expect(overlay.getByText('Rédiger le rapport')).toBeVisible();
  await expect(overlay.locator('progress')).toHaveCount(2);

  // Repli de l'overlay.
  const toggle = overlay.getByRole('button', { name: 'Agents Orqea' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(overlay.getByText('Rédiger le rapport')).toBeHidden();
  await toggle.click();
  await expect(overlay.getByText('Rédiger le rapport')).toBeVisible();

  // Notification de fin de tâche.
  await page.getByRole('button', { name: 'Envoyer task-done' }).click();
  await expect(app.getByText('Tâche terminée : Rédiger le rapport')).toBeVisible();
});

test('un jeton refusé par Orqea ne donne aucun accès : page Orqea', async ({ page }) => {
  await page.goto(`${HOST}?token=jeton-inconnu`);
  const app = page.frameLocator('#interlude');
  await expect(app.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  await expect(app.getByRole('button', { name: /Entracte/ })).toHaveCount(0);
});

test('un message d’une origine non autorisée est ignoré : aucune session, aucun jeu', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Mallory');
  await page.goto(`${EVIL_HOST}?force=1&token=${token}`);
  const app = page.frameLocator('#interlude');
  // Laisse le temps à l'hôte hostile d'envoyer auth + progression.
  await expect(app.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Envoyer task-done' }).click();

  await expect(app.getByText(/Connecté via Orqea/)).toBeHidden();
  await expect(app.getByRole('complementary')).toBeHidden();
  await expect(app.getByText(/Tâche terminée/)).toBeHidden();
  await expect(app.getByRole('button', { name: /Entracte/ })).toHaveCount(0);
});

test('un message invalide de l’hôte autorisé est ignoré', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Alice Martin');
  await page.goto(`${HOST}?token=${token}`);
  const app = page.frameLocator('#interlude');
  await acceptNotice(app);
  await expect(app.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();
  await page.getByRole('button', { name: 'Envoyer auth invalide' }).click();
  await expect(app.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();
});
