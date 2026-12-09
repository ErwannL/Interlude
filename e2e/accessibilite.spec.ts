// Audit d'accessibilité automatisé (axe-core, WCAG 2.0/2.1 A et AA) + parcours 100 % clavier.
// Thème sombre : src/theme.css le pilote via prefers-color-scheme, donc page.emulateMedia({ colorScheme }).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { login } from './orqea-login';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { generate, solveOne } from '../src/games/entracte';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa'];
const THEMES = ['light', 'dark'] as const;
const WIDTHS = [
  { label: '1280 px', width: 1280, height: 800 },
  { label: '360 px', width: 360, height: 640 },
];
const GAMES = ['Pausa', 'Respire', 'Entracte', 'Sidequest', 'Sprint', 'Relais', 'Focus', 'Cadence', 'Esquisse', 'Passerelles'];

async function audit(page: Page, where: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const report = violations.map((v) => `${v.id} (${v.impact}) : ${v.help}\n` + v.nodes.map((n) => `   ${n.target.join(' ')} -> ${n.failureSummary?.split('\n').slice(1).join(' ')}`).join('\n'));
  expect(report, `${where} : violations axe`).toEqual([]);
}

for (const theme of THEMES) {
  for (const vp of WIDTHS) {
    test.describe(`axe, thème ${theme}, ${vp.label}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height }, colorScheme: theme });

      test('sans session : présentation et pages légales', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await audit(page, 'présentation');
        for (const slug of ['mentions-legales', 'confidentialite', 'cgu']) {
          await page.goto(`/#/${slug}`);
          await expect(page.locator('article.legal h1')).toBeVisible();
          await audit(page, `légal ${slug}`);
        }
      });

      test('connecté : accueil, 10 jeux, résultat, Équipe', async ({ page }) => {
        test.setTimeout(90_000);
        await login(page);
        await expect(page.getByRole('heading', { name: 'Interlude', level: 1 })).toBeVisible();
        await audit(page, 'accueil');

        for (const name of GAMES) {
          if (name !== GAMES[0]) await page.getByRole('button', { name: '← Accueil' }).click();
          await page.getByRole('button', { name: new RegExp(name) }).click();
          await expect(page.getByRole('timer')).toBeVisible();
          await audit(page, `jeu ${name}`);
        }

        await page.getByRole('button', { name: '← Accueil' }).click();
        await page.getByRole('button', { name: /Demo/ }).click();
        await expect(page.getByRole('timer')).toBeVisible();
        for (let n = 1; n <= 9; n++) {
          if (await page.getByRole('heading', { name: /Bravo/ }).isVisible()) break;
          const cell = page.getByRole('button', { name: String(n), exact: true });
          if (await cell.isEnabled()) await cell.click();
        }
        await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
        await audit(page, 'écran de résultat');

        await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
        await page.getByRole('link', { name: 'Équipe' }).click();
        await expect(page.getByLabel('Nom', { exact: true })).toBeVisible();
        await audit(page, 'Équipe');
      });
    });
  }
}

test('Entracte : partie complète au clavier seul', async ({ page }) => {
  const puzzle = generate(createRng(dailySeed('entracte', dayKey())));
  const solution = solveOne(puzzle);
  expect(solution).not.toBeNull();
  const n = puzzle.size;

  await login(page);
  // Ouverture de la carte au clavier (aucun clic de souris dans ce test).
  await page.getByRole('button', { name: /Entracte/ }).focus();
  await page.keyboard.press('Enter');
  const cells = page.locator('.entracte-cell');
  await expect(cells).toHaveCount(n * n);

  // Tab depuis le début de page jusqu'à la grille (case à tabindex 0).
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => document.activeElement?.classList.contains('entracte-cell') ?? false);
  }
  expect(reached, 'la grille est atteignable avec Tab').toBe(true);

  let pos = await page.evaluate(() => [...document.querySelectorAll('.entracte-cell')].indexOf(document.activeElement as Element));
  for (let i = 0; i < n * n; i++) {
    if (puzzle.cells[i] !== -1) continue;
    const target = solution![i] as number;
    // Déplacement aux flèches : lignes puis colonnes.
    while (Math.floor(pos / n) !== Math.floor(i / n)) {
      await page.keyboard.press(Math.floor(pos / n) < Math.floor(i / n) ? 'ArrowDown' : 'ArrowUp');
      pos += Math.floor(pos / n) < Math.floor(i / n) ? n : -n;
    }
    while (pos % n !== i % n) {
      await page.keyboard.press(pos % n < i % n ? 'ArrowRight' : 'ArrowLeft');
      pos += pos % n < i % n ? 1 : -1;
    }
    await expect(cells.nth(i)).toBeFocused();
    // ☀ = 1 pression, ☾ = 2 pressions (Espace puis Entrée).
    await page.keyboard.press('Space');
    if (target === 1) await page.keyboard.press('Enter');
  }

  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
  await expect(page.locator('.result-text')).toBeVisible();
});
