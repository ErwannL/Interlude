import { expect, test } from '@playwright/test';
import { audit } from './axe';
import { login } from './orqea-login';
import { playEntracteToVictory } from './play-entracte';

test('Équipe : saison du mois (nom, jours restants, points) et badges, après une victoire', async ({ page }) => {
  await login(page, { name: 'Sacha Saison' });
  await playEntracteToVictory(page);
  await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
  await page.getByRole('link', { name: 'Équipe' }).click();

  await expect(page.getByRole('heading', { name: 'Saison', level: 2 })).toBeVisible();
  await expect(page.getByText(/^Saison de [a-zéûô]+ \d{4}, (\d+ jours? restants?|dernier jour de la saison)$/)).toBeVisible();
  await expect(page.getByText(/Barème par jeu et par jour : 1er 10 pts, 2e 7 pts, 3e 5 pts/)).toBeVisible();
  // Seul à jouer dans son équipe : première place du jeu, 10 points.
  const standings = page.getByRole('list', { name: 'Classement de la saison' });
  await expect(standings.getByRole('listitem')).toHaveCount(1);
  await expect(standings.getByRole('listitem').first()).toContainText('Sacha Saison — 10 pts · 1 victoire(s) · 1 jeu(x) résolu(s) (vous)');

  const mine = page.getByRole('list', { name: 'Mes badges' });
  await expect(mine.getByRole('listitem')).toHaveCount(4);
  await expect(mine.getByRole('listitem').filter({ hasText: 'Série de 7 jours' })).toContainText('pas encore obtenu');
  await audit(page, 'Équipe avec saison et badges');
});

test('badge « Premier de l’équipe » obtenu après le résultat d’un coéquipier plus lent, visible sur Équipe', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const ana = await login(page, { name: 'Ana Badge' });
  const other = await browser.newContext({ baseURL: baseURL ?? 'http://localhost:4173' });
  const ben = await other.newPage();
  await login(ben, { name: 'Ben Badge', boardId: ana.boardId });
  // Ben ouvre le jeu (départ enregistré) puis traîne : Ana, qui joue maintenant, sera plus rapide.
  await ben.getByRole('button', { name: /Entracte/ }).click();
  await expect(ben.getByRole('timer')).toBeVisible();
  await ben.waitForTimeout(12_000);
  await playEntracteToVictory(page);
  // Ana est seule classée : pas encore de badge.
  await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
  await page.getByRole('link', { name: 'Équipe' }).click();
  const mine = page.getByRole('list', { name: 'Mes badges' });
  await expect(mine.getByRole('listitem').filter({ hasText: 'Premier de l’équipe' })).toContainText('pas encore obtenu');

  await playEntracteToVictory(ben, { open: false });
  await page.reload();
  await expect(mine.getByRole('listitem').filter({ hasText: 'Premier de l’équipe' })).toContainText('obtenu le');
  // Classement de saison : Ana 10 pts devant Ben 7 pts ; Ben voit le badge d'Ana dans « Dans l’équipe ».
  const standings = page.getByRole('list', { name: 'Classement de la saison' });
  await expect(standings.getByRole('listitem').nth(0)).toContainText('Ana Badge — 10 pts');
  await expect(standings.getByRole('listitem').nth(1)).toContainText('Ben Badge — 7 pts');
  await ben.getByRole('button', { name: 'Retour à l’accueil' }).click();
  await ben.getByRole('link', { name: 'Équipe' }).click();
  await expect(ben.getByRole('list', { name: 'Badges de l’équipe' })).toContainText('Ana Badge : Premier de l’équipe');
  await audit(ben, 'Équipe avec badges de l’équipe');
  await other.close();
});

test('l’écran de résultat annonce un badge nouvellement obtenu dans une région live', async ({ page }) => {
  await login(page, { name: 'Lou Live' });
  const player = { id: 'u', displayName: 'Lou Live' };
  let calls = 0;
  await page.route('**/api/badges?scope=me', async (route) => {
    calls += 1;
    const badges = calls === 1 ? [] : [{ id: 'streak-7', earnedOn: '2026-12-09' }];
    await route.fulfill({ json: { definitions: ['streak-7'], me: { player, badges }, team: [] } });
  });
  await playEntracteToVictory(page);
  const news = page.locator('.badge-news');
  await expect(news).toHaveAttribute('aria-live', 'polite');
  await expect(news).toHaveText('Nouveau badge obtenu : Série de 7 jours.');
  await audit(page, 'résultat avec annonce de badge');
});
