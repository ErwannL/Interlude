import { expect, test } from '@playwright/test';
import { login } from './orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { sidequestGame } from '../src/games/sidequest';
import { BAND_NAMES, feedback } from '../src/games/sidequest/logic';

test('Sidequest : mot inconnu refusé, essai valide avec température et direction exactes', async ({ page }) => {
  const target = sidequestGame.generate(createRng(dailySeed('sidequest', dayKey()))).target;
  const guess = target === 'TABLE' ? 'ECOLE' : 'TABLE';

  await login(page);
  await page.getByRole('button', { name: /Sidequest/ }).click();

  const input = page.getByLabel(/Votre mot de 5 lettres/);
  await input.fill('ZZZZZ');
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'pas dans la liste' })).toBeVisible();

  // Clavier virtuel AZERTY : on saisit l'essai.
  await input.fill('');
  for (const l of guess) await page.getByRole('button', { name: l, exact: true }).click();
  await expect(input).toHaveValue(guess);
  await page.getByRole('button', { name: 'Entrer', exact: true }).click();

  const history = page.getByRole('list', { name: 'Historique des essais' });
  const row = history.locator('li').first();
  await expect(row.locator('.sq-cell')).toHaveCount(5);
  await expect(row.locator('.sq-word')).toHaveText(guess);
  const fb = feedback(guess, target);
  await expect(row.locator('.sq-name')).toHaveText(BAND_NAMES[fb.band]);
  await expect(row.locator('.sq-dir')).toHaveText(fb.dir > 0 ? '▼ après' : '▲ avant');
  await expect(row.locator('.sq-sr')).toContainText(`Température : ${BAND_NAMES[fb.band]}`);
  // Les bornes alphabétiques se mettent à jour.
  await expect(page.locator('.sq-bounds')).toContainText(guess);
});
