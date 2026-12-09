import { expect, test, type Page } from '@playwright/test';
import { login } from './orqea-login';

async function playDemoToVictory(page: Page): Promise<void> {
  for (let n = 1; n <= 9; n++) {
    const cell = page.getByRole('button', { name: String(n), exact: true });
    if (await cell.isEnabled()) await cell.click();
    if (await page.getByText('Bravo !').first().isVisible()) break;
  }
}

test.use({ timezoneId: 'Europe/Paris', locale: 'fr-FR' });

test('onglet ouvert à travers minuit UTC : message, nouveau puzzle chargé, série conservée', async ({ page }) => {
  // 23:59:30 UTC le 9 décembre (00:59:30 le 10 à Paris).
  await page.clock.install({ time: new Date('2026-12-09T23:59:30Z') });
  await login(page);
  await expect(page.getByText(/2026-12-09/)).toBeVisible();
  await page.getByRole('button', { name: /Demo/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();

  // Minuit UTC passe pendant que l'onglet reste ouvert.
  await page.clock.fastForward(60_000);
  await playDemoToVictory(page);
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();

  await expect(page.getByRole('alert')).toHaveText('Le puzzle du jour a changé');
  // Prochain minuit UTC (11 décembre 00:00 UTC) = 01:00 à Paris en hiver.
  await expect(page.locator('.next-switch')).toHaveText('Prochain puzzle à 01:00 (heure locale)');

  // Le bouton recharge le jeu pour la nouvelle date UTC ; la série du 9 n'est pas perdue.
  await page.getByRole('button', { name: 'Charger le nouveau puzzle' }).click();
  await expect(page.getByText(/2026-12-10 · 🔥 1/)).toBeVisible();
  const demo = page.getByRole('button', { name: /Demo/ });
  await expect(demo).toBeVisible();
  await expect(demo).not.toContainText('✓');
});
