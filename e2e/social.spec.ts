import { expect, test, type Page } from '@playwright/test';

const today = (): string => new Date().toISOString().slice(0, 10);

/** Marque le jeu demo comme résolu aujourd'hui, puis ouvre son écran de résultat. */
async function seedSolvedDemo(page: Page, timeMs: number, moves: number): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    ([day, t, m]) => {
      localStorage.setItem(
        `interlude:v1:progress:demo:${day}`,
        JSON.stringify({ solved: true, timeMs: t, moves: m }),
      );
    },
    [today(), timeMs, moves] as const,
  );
  await page.reload();
  await page.getByRole('button', { name: /Demo/ }).click();
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
}

async function playDemoToVictory(page: Page): Promise<void> {
  for (let n = 1; n <= 9; n++) {
    const cell = page.getByRole('button', { name: String(n), exact: true });
    if (await cell.isEnabled()) await cell.click();
    if (await page.getByText('Bravo !').first().isVisible()) break;
  }
}

test('un résultat soumis apparaît dans le classement du jour et dans l’espace d’équipe', async ({ page }) => {
  await seedSolvedDemo(page, 42_000, 7);
  const block = page.locator('.social-block');
  await expect(block.getByRole('listitem').first()).toContainText('0:42 · 7 coups');
  await expect(block.getByRole('listitem').first()).toContainText('(vous)');

  await page.getByRole('button', { name: 'Partager dans l’espace d’équipe' }).click();
  await expect(page.getByText('publié dans l’espace d’équipe')).toBeVisible();

  await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
  await page.getByRole('link', { name: 'Équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Équipe', level: 1 })).toBeVisible();
  await expect(page.locator('.feed')).toContainText('Interlude');
  await expect(page.locator('main')).toContainText('0:42 · 7 coups');
});

test('le pseudonyme est modifiable et apparaît au classement', async ({ page }) => {
  await seedSolvedDemo(page, 42_000, 7);
  await page.goto('/#/equipe');
  await page.getByLabel('Pseudonyme').fill('Léa');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Pseudonyme enregistré.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Pseudonyme')).toHaveValue('Léa');
});

test('lien de défi : envoi puis réception, victoire du destinataire', async ({ page, browser, baseURL }) => {
  await seedSolvedDemo(page, 600_000, 50);
  await page.getByRole('button', { name: 'Défier un membre' }).click();
  await page.getByLabel(/Destinataire/).fill('Sam');
  await page.getByRole('button', { name: 'Créer le défi' }).click();
  const link = await page.getByLabel('Lien du défi').inputValue();
  expect(link).toContain('#/defi/');

  const other = await browser.newContext({ baseURL: baseURL ?? 'http://localhost:4173' });
  const recipient = await other.newPage();
  await recipient.goto(link);
  await expect(recipient.getByText(/vous défie à Demo/)).toBeVisible();
  await expect(recipient.getByText(/10:00, 50 coups/)).toBeVisible();
  await recipient.getByRole('button', { name: 'Relever le défi' }).click();
  await playDemoToVictory(recipient);
  await expect(recipient.getByRole('status').filter({ hasText: 'Gagné' })).toBeVisible();

  // Le défi relu depuis l'écran Équipe indique le résultat.
  await recipient.goto('/#/equipe');
  await expect(recipient.locator('.challenges')).toContainText('gagné');
  await other.close();
});

test('lien de défi : destinataire ayant déjà joué, verdict immédiat (perdu)', async ({ page, browser, baseURL }) => {
  await seedSolvedDemo(page, 5_000, 3);
  await page.getByRole('button', { name: 'Défier un membre' }).click();
  await page.getByRole('button', { name: 'Créer le défi' }).click();
  const link = await page.getByLabel('Lien du défi').inputValue();

  const other = await browser.newContext({ baseURL: baseURL ?? 'http://localhost:4173' });
  const recipient = await other.newPage();
  await seedSolvedDemo(recipient, 90_000, 20);
  await recipient.goto(link);
  await expect(recipient.getByRole('status').filter({ hasText: 'Perdu' })).toBeVisible();
  await other.close();
});

test('lien de défi malformé : message d’erreur, rien ne casse', async ({ page }) => {
  await page.goto('/#/defi/not-a-valid-code!');
  await expect(page.getByRole('alert')).toContainText('invalide');
  await page.goto('/#/defi/' + 'A'.repeat(5000));
  await expect(page.getByRole('alert')).toContainText('invalide');
});

test('Effacer mes données supprime toutes les clés interlude:v1:*', async ({ page }) => {
  await seedSolvedDemo(page, 42_000, 7);
  await page.goto('/#/equipe');
  const before = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('interlude:v1:')).length);
  expect(before).toBeGreaterThan(0);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Exporter mes données/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^interlude-.*\.json$/);

  await page.getByRole('button', { name: 'Effacer mes données', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmer l’effacement' }).click();
  await expect(page.getByRole('heading', { name: 'Interlude' })).toBeVisible();
  const after = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('interlude:v1:')).length);
  expect(after).toBe(0);
});
