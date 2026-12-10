import { expect, test } from '@playwright/test';
import { login, registerUser } from './orqea-login';

// Information et accord à la première connexion (RGPD) : la notice suit l'ouverture de la session Orqea.

test('première connexion : notice, accord, puis jeu ; l’accord est conservé au rechargement @multi', async ({ page }) => {
  const { name } = await login(page, { acceptNotice: false });
  await expect(page.getByRole('heading', { name: 'Avant de jouer : vos données dans Interlude' })).toBeVisible();
  // Aucun jeu, ni overlay Orqea, tant que la notice n'est pas acceptée ; le serveur refuse aussi.
  await expect(page.getByRole('button', { name: /Entracte/ })).toHaveCount(0);
  await expect(page.getByText(`Connecté via Orqea : ${name}`)).toBeHidden();
  const blocked = await page.request.get('/api/feed');
  expect(blocked.status()).toBe(403);
  expect(await blocked.json()).toEqual({ error: 'consent_required' });
  // Le rechargement ne contourne pas la notice.
  await page.reload();
  await expect(page.getByRole('button', { name: 'J’accepte' })).toBeVisible();

  await page.getByRole('button', { name: 'J’accepte' }).click();
  await expect(page.getByText(`Connecté via Orqea : ${name}`)).toBeVisible();
  await page.getByRole('button', { name: /Entracte/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  expect((await page.request.get('/api/feed')).status()).toBe(200);

  await page.goto('/');
  await expect(page.getByText(`Connecté via Orqea : ${name}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'J’accepte' })).toHaveCount(0);
});

test('la notice présente les données, la conservation et renvoie à la politique de confidentialité', async ({ page }) => {
  await login(page, { acceptNotice: false });
  const notice = page.getByRole('article');
  await expect(notice).toContainText('identifiant Orqea');
  await expect(notice).toContainText('messages du fil d’équipe');
  await expect(notice).toContainText('12 mois');
  await page.getByRole('link', { name: 'Lire la politique de confidentialité' }).click();
  await expect(page.getByRole('heading', { name: 'Confidentialité', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Information et accord à la première connexion' })).toBeVisible();
  await page.getByRole('link', { name: '← Accueil' }).click();
  await expect(page.getByRole('button', { name: 'J’accepte' })).toBeVisible();
});

test('« Refuser et quitter » déconnecte : page Orqea, plus de session', async ({ page }) => {
  await login(page, { acceptNotice: false });
  await page.getByRole('button', { name: 'Refuser et quitter' }).click();
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
  expect((await page.request.get('/api/me')).status()).toBe(401);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Interlude s’ouvre depuis Orqea' })).toBeVisible();
});

test('l’accord est lié au compte : un autre joueur voit la notice, l’export contient l’accord', async ({ page, browser, request }) => {
  const { name } = await login(page, { name: 'Zoé Accord' });
  const exp = (await (await page.request.get('/api/me/export')).json()) as { consents: { noticeVersion: number }[] };
  expect(exp.consents).toHaveLength(1);
  expect(name).toBe('Zoé Accord');

  const other = await browser.newPage();
  const { token } = await registerUser(request, 'Yann Nouveau');
  await other.goto(`/#orqea_token=${token}`);
  await expect(other.getByRole('button', { name: 'J’accepte' })).toBeVisible();
  await other.close();
});
