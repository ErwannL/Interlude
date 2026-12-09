import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('accueil → jeu demo → écran de résultat', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await login(page);
  await expect(page.getByRole('heading', { name: 'Interlude' })).toBeVisible();

  await page.getByRole('button', { name: /Demo/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();

  // Le nombre est caché : on essaie 1..9 jusqu'à la victoire.
  for (let n = 1; n <= 9; n++) {
    const done = await page.getByRole('heading', { name: /Bravo/ }).isVisible();
    if (done) break;
    const cell = page.getByRole('button', { name: String(n), exact: true });
    if (await cell.isEnabled()) await cell.click();
    if (await page.getByText('Bravo !').first().isVisible()) break;
  }

  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await expect(page.locator('.result-text')).toContainText('Interlude · Demo');

  await page.getByRole('button', { name: 'Copier le résultat' }).click();
  await expect(page.getByRole('status')).toContainText('copié');
});
