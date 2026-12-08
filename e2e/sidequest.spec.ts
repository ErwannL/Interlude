import { expect, test } from '@playwright/test';

test('Sidequest : mot inconnu refusé, essai valide avec indices', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Sidequest/ }).click();

  const input = page.getByLabel(/Votre mot de 5 lettres/);
  await input.fill('ZZZZZ');
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'pas dans la liste' })).toBeVisible();

  // Clavier virtuel AZERTY : on saisit TABLE.
  await input.fill('');
  for (const l of 'TABLE') await page.getByRole('button', { name: l, exact: true }).click();
  await expect(input).toHaveValue('TABLE');
  await page.getByRole('button', { name: 'Entrer', exact: true }).click();

  const history = page.getByRole('list', { name: 'Historique des essais' });
  const firstRow = history.locator('li').first();
  await expect(firstRow.locator('.sq-cell')).toHaveCount(5);
  await expect(firstRow).toContainText(/bien placée|présente ailleurs|absente/);
  await expect(firstRow.locator('.sq-cell small').first()).toHaveText(/[●◆✕]/);
});
