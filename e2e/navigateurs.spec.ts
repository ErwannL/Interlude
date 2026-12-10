// Fumée multi-navigateurs (@multi) : lancée sur Firefox, WebKit et iPhone 13 (WebKit mobile) en plus de Chromium.
// Aucune permission de contexte (presse-papiers, notifications) : Firefox et WebKit refusent d'en accorder certaines.
import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

const GAMES = ['Pausa', 'Respire', 'Entracte', 'Sidequest', 'Sprint', 'Relais', 'Focus', 'Cadence', 'Esquisse', 'Passerelles'];

test('accueil : connexion Orqea, programme du jour et dix jeux @multi', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('heading', { name: 'Interlude' })).toBeVisible();
  for (const name of GAMES) await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible();
});

for (const name of GAMES) {
  test(`ouvrir ${name} puis revenir à l’accueil @multi`, async ({ page }) => {
    await login(page);
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await expect(page.getByRole('timer')).toBeVisible();
    await page.getByRole('button', { name: '← Accueil' }).click();
    await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible();
  });
}

test('bascule FR/EN et thème @multi', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /English/ }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Today’s programme' })).toBeVisible();
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
