import { expect, test } from '@playwright/test';

// Interlude : http://localhost:4173 (origine autorisée au build : l'hôte est sur 4174).
// Hôte Orqea simulé : http://localhost:4174 (autorisé) ; http://localhost:4175 (non autorisé).
const HOST = 'http://localhost:4174/orqea-host.html';
const EVIL_HOST = 'http://localhost:4175/orqea-host.html?force=1';

test('lancement d’un jeu sans nouvelle connexion', async ({ page }) => {
  await page.goto(HOST);
  const app = page.frameLocator('#interlude');

  await expect(app.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();

  // Un jeu se lance dans l'iframe sans écran de connexion.
  await app.getByRole('button', { name: /Demo/ }).click();
  await expect(app.getByRole('timer')).toBeVisible();

  // Overlay de progression.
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

test('un message d’une origine non autorisée est ignoré', async ({ page }) => {
  await page.goto(EVIL_HOST);
  const app = page.frameLocator('#interlude');
  await expect(app.getByRole('heading', { name: 'Interlude' })).toBeVisible();
  // Laisse le temps à l'hôte hostile d'envoyer auth + progression.
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Envoyer task-done' }).click();

  await expect(app.getByText(/Connecté via Orqea/)).toBeHidden();
  await expect(app.getByRole('complementary')).toBeHidden();
  await expect(app.getByText(/Tâche terminée/)).toBeHidden();
  // Mode invité : le jeu reste jouable.
  await app.getByRole('button', { name: /Demo/ }).click();
  await expect(app.getByRole('timer')).toBeVisible();
});

test('un message invalide de l’hôte autorisé est ignoré', async ({ page }) => {
  await page.goto(HOST);
  const app = page.frameLocator('#interlude');
  await expect(app.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();
  await page.getByRole('button', { name: 'Envoyer auth invalide' }).click();
  await expect(app.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();
});
