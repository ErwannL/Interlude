import { expect, test, type Page } from '@playwright/test';

const ROUTES = ['/', '/#/equipe', '/#/demo', '/#/pausa', '/#/entracte', '/#/sidequest', '/#/relais', '/#/focus', '/#/respire', '/#/sprint', '/#/cadence'];

const overflows = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth || document.body.scrollWidth > window.innerWidth);

test.describe('mobile 360 px : aucun défilement horizontal', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  for (const route of ROUTES) {
    test(`écran ${route}`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      expect(await overflows(page)).toBe(false);
    });
  }

  test('écran Équipe avec un long pseudonyme', async ({ page }) => {
    await page.goto('/#/equipe');
    const name = page.getByLabel('Pseudonyme');
    await name.fill('W'.repeat(24));
    await name.blur();
    expect(await overflows(page)).toBe(false);
  });
});
