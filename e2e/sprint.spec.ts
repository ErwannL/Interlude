import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('Sprint : une erreur puis un rangement correct, sans dépendre du puzzle du jour', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Sprint/ }).click();
  const cards = page.locator('.sprint-queue .sprint-card');
  await expect(cards).toHaveCount(12);

  // Le premier mot de la carte courante désigne sa colonne.
  const columnOf = (text: string): number => {
    const w = text.trim().split(/[\s:]+/)[0]!.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (['corriger', 'regression', 'plantage', 'reparer'].includes(w)) return 1;
    if (['ajouter', 'creer', 'permettre', 'integrer'].includes(w)) return 2;
    return 3;
  };
  const good = columnOf((await cards.first().textContent()) ?? '');
  const bad = (good % 3) + 1;

  await page.keyboard.press(String(bad));
  await expect(page.locator('.sprint-message')).toContainText('+5 s');
  await expect(cards).toHaveCount(12);

  await page.keyboard.press(String(good));
  await expect(cards).toHaveCount(11);
});
