import { expect, test } from '@playwright/test';
import { login } from './orqea-login';
import { playEntracteToVictory } from './play-entracte';

test('accueil → jeu → écran de résultat', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await login(page);
  await expect(page.getByRole('heading', { name: 'Interlude' })).toBeVisible();

  await playEntracteToVictory(page);
  await expect(page.locator('.result-text')).toContainText('Interlude · Entracte');

  await page.getByRole('button', { name: 'Copier le résultat' }).click();
  await expect(page.getByRole('status')).toContainText('copié');
});
