import { expect, test } from '@playwright/test';
import { login } from './orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { sidequestGame } from '../src/games/sidequest';
import { score } from '../src/games/sidequest/logic';

const LABEL = { place: 'bien placée', ailleurs: 'présente ailleurs', absente: 'absente' } as const;
const SHAPE = { place: '●', ailleurs: '◆', absente: '✕' } as const;

test('Sidequest : mot inconnu refusé, essai valide avec indices exacts', async ({ page }) => {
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
  const cells = history.locator('li').first().locator('.sq-cell');
  await expect(cells).toHaveCount(5);
  const clues = score(guess, target);
  for (let i = 0; i < 5; i++) {
    const clue = clues[i] as keyof typeof LABEL;
    const cell = cells.nth(i);
    await expect(cell).toHaveClass(new RegExp(`\\b${clue}\\b`));
    await expect(cell).toContainText(guess[i] as string);
    await expect(cell.locator('small')).toHaveText(SHAPE[clue]);
    await expect(cell.locator('.sq-sr')).toHaveText(LABEL[clue]);
  }
});
