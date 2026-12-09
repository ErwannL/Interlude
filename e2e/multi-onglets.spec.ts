import { expect, test } from '@playwright/test';
import { login } from './orqea-login';
import { playEntracteToVictory } from './play-entracte';

test('un onglet en cours bascule sur le résultat quand un autre onglet résout le même jeu', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await login(a);
  await b.goto('/');

  await a.getByRole('button', { name: /Entracte/ }).click();
  await expect(a.getByRole('timer')).toBeVisible();

  // Onglet B : même jeu, résolu avec le solveur.
  await playEntracteToVictory(b);

  // Onglet A (jamais résolu localement) affiche le résultat avec l'issue stockée, sans toucher au jeu.
  await expect(a.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await expect(a.locator('.result-text')).toContainText('Interlude · Entracte');
  await expect(a.getByRole('timer')).toHaveCount(0);
});

test('un onglet en cours bascule sur « Raté » quand un autre onglet enregistre un échec', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await login(a);
  await b.goto('/');
  await a.getByRole('button', { name: /Entracte/ }).click();
  await expect(a.getByRole('timer')).toBeVisible();
  await b.evaluate(() => {
    const day = new Date().toISOString().slice(0, 10);
    localStorage.setItem(
      `interlude:v1:progress:entracte:${day}`,
      JSON.stringify({ solved: false, failed: true, timeMs: 4000, moves: 3 }),
    );
  });
  await expect(a.getByRole('heading', { name: /Raté/ })).toBeVisible();
});
