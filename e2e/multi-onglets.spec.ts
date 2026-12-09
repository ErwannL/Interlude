import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('un onglet en cours bascule sur le résultat quand un autre onglet résout le même jeu', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await login(a);
  await b.goto('/');

  await a.getByRole('button', { name: /Demo/ }).click();
  await expect(a.getByRole('timer')).toBeVisible();

  // Onglet B : même jeu, on cherche le nombre caché par essais successifs.
  await b.getByRole('button', { name: /Demo/ }).click();
  for (let n = 1; n <= 9; n++) {
    await b.getByRole('button', { name: String(n), exact: true }).click();
    if (await b.getByText('Bravo !').first().isVisible()) break;
  }
  await expect(b.getByRole('heading', { name: /Bravo/ })).toBeVisible();

  // Onglet A (jamais résolu localement) affiche le résultat avec l'issue stockée, sans toucher au jeu.
  await expect(a.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await expect(a.locator('.result-text')).toContainText('Interlude · Demo');
  await expect(a.getByRole('timer')).toHaveCount(0);
});

test('un onglet en cours bascule sur « Raté » quand un autre onglet enregistre un échec', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await login(a);
  await b.goto('/');
  await a.getByRole('button', { name: /Demo/ }).click();
  await expect(a.getByRole('timer')).toBeVisible();
  await b.evaluate(() => {
    const day = new Date().toISOString().slice(0, 10);
    localStorage.setItem(
      `interlude:v1:progress:demo:${day}`,
      JSON.stringify({ solved: false, failed: true, timeMs: 4000, moves: 3 }),
    );
  });
  await expect(a.getByRole('heading', { name: /Raté/ })).toBeVisible();
});
