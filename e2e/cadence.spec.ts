import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('Cadence : le jeu se charge et répond à un tap', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Cadence/ }).click();
  const pad = page.locator('.cadence-pad');
  await expect(pad).toBeVisible();
  await expect(pad).toHaveText(/commencer/);
  await pad.click();
  await expect(pad).toHaveText('Taper !');
  await expect(page.locator('.cadence-status')).toHaveText(/Préparez-vous/);
  await page.keyboard.press('Space');
  await expect(page.locator('.cadence-status')).not.toHaveText(/Préparez-vous/);
});
