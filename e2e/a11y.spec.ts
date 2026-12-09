import { expect, test, type Page } from '@playwright/test';
import { login } from './orqea-login';

const GAMES: { name: string; control: string }[] = [
  { name: 'Entracte', control: '.entracte-cell' },
  { name: 'Pausa', control: '.pausa-cell' },
  { name: 'Sidequest', control: '.sq-input' },
  { name: 'Relais', control: '#relais-input' },
  { name: 'Focus', control: '.focus-card' },
  { name: 'Respire', control: '.respire-cell' },
  { name: 'Sprint', control: '.sprint-col' },
  { name: 'Cadence', control: '.cadence-pad' },
  { name: 'Passerelles', control: '.pass-island' },
  { name: 'Esquisse', control: '.esquisse-cell' },
];

const isActive = (page: Page, selector: string): Promise<boolean> =>
  page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector);

/** Appuie sur Tab (max `limit` fois) jusqu'à ce que l'élément actif corresponde à `selector`. */
async function tabUntil(page: Page, selector: string, limit = 60): Promise<boolean> {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    if (await isActive(page, selector)) return true;
  }
  return false;
}

/** Le focus clavier doit se voir : contour (ou ombre) non nul sur l'élément actif. */
async function expectVisibleFocus(page: Page): Promise<void> {
  const visible = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return false;
    const cs = getComputedStyle(el);
    const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
    return outline || cs.boxShadow !== 'none';
  });
  expect(visible, 'indicateur de focus visible').toBe(true);
}

test('accueil : Tab atteint le son, chaque jeu, Équipe et les liens légaux', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('heading', { name: 'Interlude', level: 1 })).toBeVisible();
  expect(await tabUntil(page, '.toolbar button', 5)).toBe(true);
  await expectVisibleFocus(page);
  for (const { name } of GAMES) {
    expect(await tabUntil(page, `button.game-card`, 5), `carte ${name}`).toBe(true);
    await expectVisibleFocus(page);
  }
  expect(await tabUntil(page, 'a[href="#/equipe"]', 20)).toBe(true);
  await expectVisibleFocus(page);
  expect(await tabUntil(page, '.site-footer a', 5)).toBe(true);
  await expectVisibleFocus(page);
});

test('accueil : chaque carte de jeu reçoit le focus clavier', async ({ page }) => {
  await login(page);
  // L'accord à la notice se fait à la souris : une touche rend la modalité clavier, sans quoi focus() ne montre pas :focus-visible.
  await page.keyboard.press('Shift');
  for (const { name } of GAMES) {
    const card = page.getByRole('button', { name: new RegExp(name) });
    await card.focus();
    await expect(card).toBeFocused();
    await expectVisibleFocus(page);
  }
});

for (const { name, control } of GAMES) {
  test(`${name} : le contrôle principal est atteignable au clavier, avec focus visible`, async ({ page }) => {
    await login(page);
    // Ouverture au clavier : c'est le parcours d'un utilisateur sans souris.
    await page.getByRole('button', { name: new RegExp(name) }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(control).first()).toBeVisible();
    const reached = (await isActive(page, control)) || (await tabUntil(page, control));
    expect(reached, `${name} : focus sur ${control}`).toBe(true);
    await expectVisibleFocus(page);
  });
}
