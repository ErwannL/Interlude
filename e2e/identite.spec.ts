import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

const GAMES = ['Entracte', 'Pausa', 'Sidequest', 'Relais', 'Focus', 'Respire', 'Sprint', 'Cadence', 'Esquisse', 'Passerelles'];

test('accueil : logo, slogan et les 10 jeux avec icône', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('heading', { name: 'Interlude', level: 1 })).toBeVisible();
  await expect(page.locator('.hero .logo svg')).toBeVisible();
  await expect(page.getByText('Détendez-vous pendant que vos agents traitent vos tâches.')).toBeVisible();
  for (const name of GAMES) {
    const card = page.getByRole('button', { name: new RegExp(name) });
    await expect(card).toBeVisible();
    await expect(card.locator('.icon svg')).toHaveCount(1);
    await expect(card.locator('.icon')).toHaveAttribute('aria-hidden', 'true');
  }
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /favicon\.svg$/);
});

test('bascule du son, persistée', async ({ page }) => {
  await login(page);
  const toggle = page.getByRole('button', { name: /Sons/ });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('interlude:v1:sound'))).toBe('on');
  await page.reload();
  await expect(page.getByRole('button', { name: /Sons/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Sons/ }).click();
  expect(await page.evaluate(() => localStorage.getItem('interlude:v1:sound'))).toBe('off');
});

test('pages légales accessibles depuis le pied de page, au clavier', async ({ page }) => {
  await login(page);
  await page.getByRole('link', { name: 'Mentions légales' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Mentions légales', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Confidentialité' }).click();
  await expect(page.getByText('Aucun suivi')).toBeVisible();
  await page.getByRole('link', { name: '← Accueil' }).click();
  await expect(page.getByRole('heading', { name: 'Interlude', level: 1 })).toBeVisible();
});

test('mobile : pas de défilement horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await login(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
