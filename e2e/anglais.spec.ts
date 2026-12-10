import { expect, test, type Page } from '@playwright/test';
import { registerUser } from './orqea-login';
import { playEntracteToVictory } from './play-entracte';

// Version anglaise : le navigateur annonce « en-US » ; la bascule FR/EN est mémorisée dans localStorage.
test.use({ locale: 'en-US' });

/** Du français sur un écran anglais : lettres accentuées ou mots courants de l'interface française. */
const FRENCH = /[àâçéèêëîïôùûü]|Accueil|Programme du jour|Équipe|Bravo|Détendez/;

/** Texte de l'écran sans le bouton de bascule, dont le libellé « Français » est volontaire. */
const screenText = (page: Page): Promise<string> =>
  page.locator('main').evaluate((m) => {
    const copy = m.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('.lang-toggle').forEach((n) => n.remove());
    return copy.innerText ?? copy.textContent ?? '';
  });

test('sans session : l’écran est en anglais, avec un lien vers le français', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Interlude opens from Orqea' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Orqea' })).toBeVisible();
  await page.getByRole('link', { name: /français/i }).click();
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});

test('parcours en anglais : notice, accueil, jeu, résultat, équipe, légal, bascule en français @multi', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Alice Martin');
  await page.goto(`/#orqea_token=${token}`);

  // Notice d'information
  // Texte de référence : français même en mode anglais (lang="fr"), précédé d'un résumé anglais.
  await expect(page.getByRole('heading', { name: 'Avant de jouer : vos données dans Interlude' })).toBeVisible();
  await expect(page.locator('article.consent-notice [lang="fr"]')).toContainText('12 mois');
  await expect(page.locator('article.consent-notice .legal-summary')).toContainText('information notice');
  await page.getByRole('button', { name: 'I accept' }).click();

  // Accueil
  await expect(page.getByText('Connected via Orqea: Alice Martin')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Today’s programme' })).toBeVisible();
  await expect(page.getByText('Unwind while your agents handle your tasks.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Team' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(FRENCH.test(await screenText(page)), await screenText(page)).toBe(false);

  // Un jeu : règle en anglais, puis victoire et résultat
  await page.getByRole('button', { name: /Entracte/ }).click();
  await expect(page.locator('.entracte-rule').first()).toContainText('never three identical notes in a row');
  await expect(page.locator('.entracte-cell').first()).toHaveAttribute('aria-label', /Row 1, column 1/);
  await playEntracteToVictory(page, { open: false, challenge: true });
  await expect(page.getByRole('heading', { name: 'Well done!' })).toBeVisible();
  await expect(page.getByText(/Next puzzle at \d\d:\d\d \(local time\)/)).toBeVisible();
  await expect(page.getByText(/^Interlude · Entracte · \d{4}-\d\d-\d\d · \d+:\d\d/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Today’s team ranking' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy the result' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share in the team space' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Challenge a member' })).toBeVisible();
  await expect(page.locator('.social-block').getByRole('listitem').first()).toContainText('Alice Martin');
  await expect(page.locator('.social-block').getByRole('listitem').first()).toContainText(/moves/);
  expect(FRENCH.test(await screenText(page)), await screenText(page)).toBe(false);

  // Équipe
  await page.getByRole('button', { name: 'Back to home' }).click();
  await page.getByRole('link', { name: 'Team' }).click();
  await expect(page.getByRole('heading', { name: 'Team', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Day streaks' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Badges', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export my server data (JSON)' })).toBeVisible();
  await expect(page.getByText(/Season of [A-Z][a-z]+ \d{4}/)).toBeVisible();
  const team = await screenText(page);
  expect(FRENCH.test(team.replace('Alice Martin', '')), team).toBe(false);

  // Pages légales : titre anglais, résumé anglais, texte français balisé
  await page.getByRole('link', { name: '← Home' }).click();
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
  await expect(page.getByText('This page is only available in French.')).toBeVisible();
  await expect(page.locator('.legal div[lang="fr"]')).toContainText('Compte Orqea obligatoire');
  await page.getByRole('link', { name: '← Home' }).click();

  // Bascule FR/EN : mémorisée dans localStorage, conservée au rechargement
  await page.getByRole('button', { name: 'Passer en français' }).click();
  await expect(page.getByRole('heading', { name: 'Programme du jour' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  expect(await page.evaluate(() => localStorage.getItem('interlude:lang'))).toBe('fr');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Programme du jour' })).toBeVisible();
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await expect(page.getByRole('heading', { name: 'Today’s programme' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('interlude:lang'))).toBe('en');
});

test('un navigateur français reste en français ; le choix mémorisé l’emporte sur la langue du navigateur', async ({ browser, request }) => {
  const fr = await browser.newContext({ locale: 'fr-FR' });
  const page = await fr.newPage();
  const { token } = await registerUser(request, 'Bob Durand');
  await page.goto(`/#orqea_token=${token}`);
  await page.getByRole('button', { name: 'J’accepte' }).click();
  await expect(page.getByRole('heading', { name: 'Programme du jour' })).toBeVisible();
  await page.evaluate(() => localStorage.setItem('interlude:lang', 'en'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today’s programme' })).toBeVisible();
  await fr.close();
});
