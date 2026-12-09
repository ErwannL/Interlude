// Carte 275 : axe sur les états EN COURS de partie (10 jeux après quelques coups), les écrans « Raté », le mode détendu
// et les écrans de défi ; mouvement réduit ; titres de page ; bouton Sons. L'overlay des agents et les toasts sont dans
// serveur.spec.ts (l'état des agents du faux Orqea est global, ces tests y sont sérialisés).
import { expect, test, type Page } from '@playwright/test';
import { audit, THEMES, WIDTHS, useTheme } from './axe';
import { login } from './orqea-login';
import { playEntracteToVictory } from './play-entracte';
import { createRng, dailySeed, dayKey } from '../src/core/seed';
import { COLUMNS, generate as generateSprint } from '../src/games/sprint/logic';
import { sidequestGame } from '../src/games/sidequest';
import { MAX_TRIES as SIDEQUEST_TRIES } from '../src/games/sidequest/logic';
import { ACCEPTED as SIDEQUEST_WORDS } from '../src/games/sidequest/words';
import { ACCEPTED as RELAIS_WORDS } from '../src/games/relais/accepted';
import { differsByOneLetter } from '../src/games/relais/logic';
import { beatTimes, LEAD_IN, RELAXED_SLOWDOWN } from '../src/games/cadence/logic';
import { generate as generateCadence } from '../src/games/cadence/logic';

const GAMES = ['Pausa', 'Respire', 'Entracte', 'Sidequest', 'Sprint', 'Relais', 'Focus', 'Cadence', 'Esquisse', 'Passerelles'] as const;
type GameName = (typeof GAMES)[number];

const home = (page: Page) => page.getByRole('button', { name: '← Accueil' }).click();
const open = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(name) }).click();

/** Mots acceptés de Sidequest différents du mot du jour. */
function sidequestGuesses(n: number): string[] {
  const target = sidequestGame.generate(createRng(dailySeed('sidequest', dayKey()))).target;
  return SIDEQUEST_WORDS.filter((w) => w.length === 5 && w !== target).slice(0, n);
}

async function guess(page: Page, word: string): Promise<void> {
  await page.getByLabel(/Votre mot de 5 lettres/).fill(word);
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
}

/** Quelques coups dans chaque jeu, y compris des coups invalides (erreurs, indices) : l'état audité est celui d'une partie en cours. */
const MOVES: Record<GameName, (page: Page) => Promise<void>> = {
  Pausa: async (page) => {
    const cells = page.locator('.pausa-cell');
    for (const i of [0, 1, 2, 7, 8]) {
      await cells.nth(i).click();
      await cells.nth(i).click();
    }
  },
  Respire: async (page) => {
    const cells = page.locator('.respire-cell');
    for (const i of [0, 1, 2, 6, 12]) await cells.nth(i).click();
  },
  Entracte: async (page) => {
    const cells = page.locator('.entracte-cell:not([aria-disabled="true"])');
    for (const i of [0, 0, 1, 2]) await cells.nth(i).click();
  },
  Sidequest: async (page) => {
    await guess(page, 'ZZZZZ');
    for (const w of sidequestGuesses(2)) await guess(page, w);
  },
  Sprint: async (page) => {
    await page.keyboard.press('1');
    await page.keyboard.press('2');
    await page.keyboard.press('3');
  },
  Relais: async (page) => {
    const chain = page.getByRole('list', { name: 'Chaîne de mots' });
    const start = ((await chain.getByRole('listitem').first().textContent()) ?? '').trim();
    const input = page.getByLabel('Mot suivant (4 lettres)');
    await input.fill('ZZZZ');
    await input.press('Enter');
    const next = RELAIS_WORDS.find((w) => differsByOneLetter(start, w)) as string;
    await input.fill(next);
    await input.press('Enter');
  },
  Focus: async (page) => {
    const cards = page.locator('.focus-card');
    await cards.nth(0).click();
    await cards.nth(1).click();
    await cards.nth(2).click();
  },
  Cadence: async (page) => {
    await page.locator('.cadence-pad').click();
    await page.waitForTimeout(2100);
    await page.keyboard.press('Space');
  },
  Esquisse: async (page) => {
    const cells = page.locator('.esquisse-cell');
    for (const i of [0, 1, 2, 5]) await cells.nth(i).click();
  },
  Passerelles: async (page) => {
    const islands = page.locator('.pass-island');
    await islands.nth(0).click();
    await islands.nth(1).click();
    await islands.nth(0).click();
  },
};

for (const theme of THEMES) {
  for (const vp of WIDTHS) {
    const heavy = (theme === 'light') === (vp.width === 1280);
    test.describe(`axe en jeu, thème ${theme}, ${vp.label}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });
      useTheme(theme);

      test('10 jeux après quelques coups', async ({ page }) => {
        test.setTimeout(180_000);
        await login(page);
        for (const name of GAMES) {
          if (name !== GAMES[0]) await home(page);
          await open(page, name);
          await expect(page.getByRole('heading', { level: 1, name: new RegExp(name) })).toBeVisible();
          await MOVES[name](page);
          await audit(page, `${name} en cours de partie`);
        }
      });

      test('Sidequest perdu : message d’échec puis écran « Raté »', async ({ page }) => {
        test.setTimeout(90_000);
        await login(page);
        await open(page, 'Sidequest');
        for (const w of sidequestGuesses(SIDEQUEST_TRIES)) await guess(page, w);
        await expect(page.locator('.sq-msg')).toContainText('Perdu');
        await audit(page, 'Sidequest, partie perdue');
        await expect(page.getByRole('heading', { name: /Raté/ })).toBeVisible({ timeout: 10_000 });
        await audit(page, 'écran Raté (Sidequest)');
      });

      test('mode détendu : accueil, Cadence et Sprint en cours', async ({ page }) => {
        await login(page);
        const option = page.getByLabel(/Mode détendu/);
        await option.check();
        await audit(page, 'accueil, mode détendu activé');
        await open(page, 'Sprint');
        await expect(page.locator('.sprint > p').first()).toContainText('Mode détendu');
        await page.keyboard.press('1');
        await page.keyboard.press('2');
        await page.keyboard.press('3');
        await audit(page, 'Sprint en mode détendu');
        await home(page);
        await open(page, 'Cadence');
        await expect(page.locator('.cadence > p').first()).toContainText('Mode détendu');
        await page.locator('.cadence-pad').click();
        await audit(page, 'Cadence en mode détendu (démarrée)');
      });

      if (heavy) {
        test('Cadence ratée : message puis écran « Raté »', async ({ page }) => {
          test.setTimeout(120_000);
          await login(page);
          await open(page, 'Cadence');
          await page.locator('.cadence-pad').click();
          // Aucun tap : la séquence se termine sur un échec.
          await expect(page.locator('.cadence-status')).toContainText('Raté :', { timeout: 60_000 });
          await audit(page, 'Cadence, partie ratée');
          await expect(page.getByRole('heading', { name: /Raté/ })).toBeVisible({ timeout: 10_000 });
          await audit(page, 'écran Raté (Cadence)');
        });

        test('défi : écran du défi, partie en défi, verdict', async ({ page, browser, baseURL }) => {
          test.setTimeout(150_000);
          const author = await login(page, { name: 'Ana Défi' });
          await open(page, 'Entracte');
          await playEntracteToVictory(page, { open: false });
          await audit(page, 'résultat avec bloc social');
          await page.getByRole('button', { name: 'Défier un membre' }).click();
          await page.getByRole('button', { name: 'Créer le défi' }).click();
          const link = await page.getByLabel('Lien du défi').inputValue();
          await audit(page, 'résultat, panneau de défi ouvert et lien créé');

          const other = await browser.newContext({ baseURL: baseURL ?? 'http://localhost:4173', viewport: { width: vp.width, height: vp.height } });
          if (theme === 'light') await other.addInitScript(() => localStorage.setItem('interlude:v1:theme', 'light'));
          const recipient = await other.newPage();
          await login(recipient, { name: 'Ben Défi', boardId: author.boardId });
          await recipient.goto(link);
          await expect(recipient.getByRole('button', { name: 'Relever le défi' })).toBeVisible();
          await audit(recipient, 'écran de défi reçu');
          await recipient.getByRole('button', { name: 'Relever le défi' }).click();
          await expect(recipient.getByRole('timer')).toBeVisible();
          await audit(recipient, 'défi en cours de partie');
          await playEntracteToVictory(recipient, { open: false, challenge: true });
          await expect(recipient.getByRole('status').filter({ hasText: /Gagné|Perdu|Égalité/ })).toBeVisible();
          await audit(recipient, 'verdict du défi');
          await other.close();
        });

        test('résultat en mode détendu : non classé, compté pour la série', async ({ page }) => {
          test.setTimeout(90_000);
          await login(page);
          await page.getByLabel(/Mode détendu/).check();
          await open(page, 'Sprint');
          // Plancher de plausibilité du serveur : 1 s par carte (12 cartes).
          await page.waitForTimeout(12_500);
          const puzzle = generateSprint(createRng(dailySeed('sprint', dayKey())));
          // Une erreur volontaire d'abord : sans pénalité en mode détendu.
          const first = puzzle.cards[0]!;
          const firstCol = COLUMNS.findIndex((c) => c.id === first.column);
          await page.keyboard.press(String(((firstCol + 1) % 3) + 1));
          await expect(page.locator('.sprint-message')).toContainText('Sans pénalité');
          for (const card of puzzle.cards) await page.keyboard.press(String(COLUMNS.findIndex((c) => c.id === card.column) + 1));
          await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible();
          await expect(page.locator('.relaxed-note')).toContainText('n’apparaît pas dans le classement');
          await expect(page.locator('.social-block')).toContainText('Aucun résultat pour le moment.');
          await expect(page.locator('.social-block')).toContainText('Série : 1 jour(s)');
          await expect(page.getByRole('button', { name: 'Défier un membre' })).toHaveCount(0);
          await expect(page.locator('.result-text')).toContainText('détendu');
          await audit(page, 'résultat en mode détendu');
        });
      }
    });
  }
}

test('Cadence en mode détendu : séquence ralentie réussie en jouant, résultat accepté mais non classé', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  await page.getByLabel(/Mode détendu/).check();
  await open(page, 'Cadence');
  // Le chrono n'est pas affiché en mode détendu (aucune pression du temps).
  await expect(page.getByRole('timer')).toBeHidden();
  const times = beatTimes(generateCadence(createRng(dailySeed('cadence', dayKey()))), LEAD_IN, RELAXED_SLOWDOWN);
  // Les taps sont planifiés dans la page, relativement au premier tap : pas de latence Playwright dans le rythme.
  await page.evaluate((beats) => {
    const pad = document.querySelector<HTMLElement>('.cadence-pad')!;
    pad.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    const t0 = performance.now();
    for (const b of beats) {
      window.setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' })), Math.max(0, b - (performance.now() - t0)));
    }
  }, times);
  await expect(page.getByRole('heading', { name: /Bravo/ })).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.relaxed-note')).toBeVisible();
  await expect(page.locator('.social-block')).toContainText('Aucun résultat pour le moment.');
  await expect(page.locator('.social-block')).toContainText('Série : 1 jour(s)');
});

test('mode détendu : option annoncée, mémorisée, verrouillée une fois la partie commencée', async ({ page }) => {
  await login(page);
  const option = page.getByLabel(/Mode détendu/);
  await expect(option).not.toBeChecked();
  await expect(page.getByText(/Le résultat n’est pas classé, mais il compte pour votre série de jours/)).toBeVisible();
  await expect(option).toHaveAccessibleDescription(/pas classé/);
  await option.check();
  await page.reload();
  await expect(page.getByLabel(/Mode détendu/)).toBeChecked();

  // Sprint : un coup en mode détendu verrouille le mode du jour, même si la préférence change ensuite.
  await open(page, 'Sprint');
  await page.keyboard.press('1');
  await home(page);
  await page.getByLabel(/Mode détendu/).uncheck();
  await open(page, 'Sprint');
  await expect(page.locator('.sprint > p').first()).toContainText('Mode détendu');
  // Un jeu sans mode détendu n'est pas affecté.
  await home(page);
  await open(page, 'Focus');
  await expect(page.getByRole('timer')).toBeVisible();
});

test.describe('mouvement réduit (prefers-reduced-motion: reduce)', () => {
  test.use({ reducedMotion: 'reduce' });

  /** Aucun élément (ni ::before / ::after) n'a d'animation ni de transition, et aucune animation ne tourne. */
  async function expectNoMotion(page: Page, where: string): Promise<void> {
    await page.waitForTimeout(150);
    const offenders = await page.evaluate(() => {
      const bad: string[] = [];
      const zero = (v: string): boolean => v.split(',').every((d) => parseFloat(d) === 0);
      for (const el of document.querySelectorAll('body, body *')) {
        for (const pseudo of [null, '::before', '::after']) {
          const cs = getComputedStyle(el, pseudo);
          if (cs.animationName !== 'none' && !zero(cs.animationDuration)) bad.push(`${el.tagName}.${(el as HTMLElement).className} ${pseudo ?? ''} animation ${cs.animationName}`);
          if (!zero(cs.transitionDuration)) bad.push(`${el.tagName}.${(el as HTMLElement).className} ${pseudo ?? ''} transition ${cs.transitionDuration}`);
        }
      }
      const running = document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.constructor.name + ':' + String((a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty));
      return [...bad, ...running];
    });
    expect(offenders, `${where} : animations ou transitions actives`).toEqual([]);
  }

  test('aucune animation ni transition : accueil, 10 jeux en cours, résultat', async ({ page }) => {
    test.setTimeout(180_000);
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    await login(page);
    await expectNoMotion(page, 'accueil');
    for (const name of GAMES) {
      if (name !== GAMES[0]) await home(page);
      await open(page, name);
      await MOVES[name](page);
      await expectNoMotion(page, `${name} en cours de partie`);
      if (name === 'Cadence') {
        // L'indicateur ●/○ remplace le marqueur animé.
        await expect(page.locator('.cadence-track')).toBeHidden();
        await expect(page.locator('.cadence-static')).toBeVisible();
      }
    }
  });

  test('aucune animation ni transition sur l’écran de résultat et sur Équipe', async ({ page }) => {
    test.setTimeout(60_000);
    await login(page);
    await playEntracteToVictory(page);
    await expectNoMotion(page, 'écran de résultat');
    await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
    await page.getByRole('link', { name: 'Équipe' }).click();
    await expect(page.getByRole('heading', { name: 'Équipe', level: 1 })).toBeVisible();
    await expectNoMotion(page, 'Équipe');
  });

  test('l’erreur de Sprint ne secoue pas la carte (animation supprimée)', async ({ page }) => {
    await login(page);
    await open(page, 'Sprint');
    const puzzle = generateSprint(createRng(dailySeed('sprint', dayKey())));
    const firstCol = COLUMNS.findIndex((c) => c.id === puzzle.cards[0]!.column);
    await page.keyboard.press(String(((firstCol + 1) % 3) + 1));
    const card = page.locator('.sprint-card.is-bounce');
    await expect(card).toHaveCount(1);
    expect(await card.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
});

test('sans préférence de mouvement réduit, l’erreur de Sprint reste animée (le test de contrôle détecte bien le mouvement)', async ({ page }) => {
  await login(page);
  await open(page, 'Sprint');
  const puzzle = generateSprint(createRng(dailySeed('sprint', dayKey())));
  const firstCol = COLUMNS.findIndex((c) => c.id === puzzle.cards[0]!.column);
  await page.keyboard.press(String(((firstCol + 1) % 3) + 1));
  const card = page.locator('.sprint-card.is-bounce');
  expect(await card.evaluate((el) => getComputedStyle(el).animationName)).toBe('sprint-bounce');
});

test.describe('titre du document', () => {
  test('un titre par écran : « Jeu · Interlude »', async ({ page }) => {
    test.setTimeout(120_000);
    await login(page);
    await expect(page).toHaveTitle('Interlude');
    for (const name of GAMES) {
      if (name !== GAMES[0]) await home(page);
      await open(page, name);
      await expect(page).toHaveTitle(`${name} · Interlude`);
    }
    await home(page);
    await expect(page).toHaveTitle('Interlude');
    await page.getByRole('link', { name: 'Équipe' }).click();
    await expect(page).toHaveTitle('Équipe · Interlude');
    await page.getByRole('link', { name: '← Accueil' }).click();
    await page.getByRole('link', { name: 'Mentions légales' }).click();
    await expect(page).toHaveTitle('Mentions légales · Interlude');
    await page.getByRole('link', { name: 'Confidentialité' }).click();
    await expect(page).toHaveTitle('Confidentialité · Interlude');
  });

  test('écran de résultat (réussi ou raté) et défi invalide', async ({ page }) => {
    test.setTimeout(90_000);
    await login(page);
    await open(page, 'Sidequest');
    for (const w of sidequestGuesses(SIDEQUEST_TRIES)) await guess(page, w);
    await expect(page.getByRole('heading', { name: /Raté/ })).toBeVisible({ timeout: 10_000 });
    await expect(page).toHaveTitle('Raté Sidequest · Interlude');
    await page.goto('/#/defi/invalide!');
    await expect(page).toHaveTitle('Défi · Interlude');
  });
});

test('le bouton Sons garde un libellé stable : seul aria-pressed change', async ({ page }) => {
  await login(page);
  const toggle = page.getByRole('button', { name: 'Sons', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // Le nom accessible n'a pas bougé (« Sons » seul) ; l'état visible est masqué aux lecteurs d'écran.
  await expect(page.getByRole('button', { name: 'Sons', exact: true })).toHaveCount(1);
  await expect(toggle.locator('.toggle-state')).toHaveAttribute('aria-hidden', 'true');
  await expect(toggle).toContainText('activés');
});
