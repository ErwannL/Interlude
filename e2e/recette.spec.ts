import { expect, test, type Page } from '@playwright/test';
import { login } from './orqea-login';

const ROUTES = ['/', '/#/equipe', '/#/demo', '/#/pausa', '/#/entracte', '/#/sidequest', '/#/relais', '/#/focus', '/#/respire', '/#/sprint', '/#/cadence', '/#/esquisse', '/#/passerelles'];

const overflows = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth || document.body.scrollWidth > window.innerWidth);

test.describe('mobile 360 px : aucun défilement horizontal', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('page « Interlude s’ouvre depuis Orqea » (sans session)', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
    expect(await overflows(page)).toBe(false);
  });

  for (const route of ROUTES) {
    test(`écran ${route}`, async ({ page }) => {
      await login(page);
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      expect(await overflows(page)).toBe(false);
    });
  }

  test('écran Équipe avec un long nom Orqea', async ({ page }) => {
    await login(page, { name: 'W'.repeat(24) });
    await page.getByRole('link', { name: 'Équipe' }).click();
    await expect(page.getByLabel('Nom', { exact: true })).toHaveValue('W'.repeat(24));
    expect(await overflows(page)).toBe(false);
  });
});
