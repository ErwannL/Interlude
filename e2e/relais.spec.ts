import { expect, test } from '@playwright/test';
import { login } from './orqea-login';
import { differsByOneLetter } from '../src/games/relais/logic';
import { ACCEPTED } from '../src/games/relais/accepted';

test('Relais : saisie d’un mot valide puis d’un mot invalide', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Relais/ }).click();

  await expect(page.getByText(/Longueur optimale/)).toBeVisible();
  const chain = page.getByRole('list', { name: 'Chaîne de mots' });
  const start = (await chain.getByRole('listitem').first().textContent()) ?? '';
  expect(start).toMatch(/^[A-Z]{4}$/);

  // Mot invalide : message d'erreur dans la zone aria-live.
  const input = page.getByLabel('Mot suivant (4 lettres)');
  await input.fill('ZZZZ');
  await input.press('Enter');
  await expect(page.locator('#relais-message')).toContainText(/Changez exactement une lettre/);

  // Mot valide : un voisin du mot de départ (hors arrivée ou non, peu importe).
  const next = ACCEPTED.find((w) => differsByOneLetter(start, w)) as string;
  await input.fill(next.toLowerCase());
  await input.press('Enter');
  await expect(page.locator('#relais-message')).toContainText(`« ${next} » ajouté`);
  await expect(chain.getByRole('listitem').nth(1)).toHaveText(next);

  // Annulation.
  await page.getByRole('button', { name: 'Annuler le dernier mot' }).click();
  await expect(page.locator('#relais-message')).toContainText('retiré');
});
