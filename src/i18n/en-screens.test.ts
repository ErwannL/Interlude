// @vitest-environment jsdom
// Aucun texte français ne doit fuiter en mode anglais sur les écrans clés : accueil, jeux, résultats, partage, notice, écran sans session.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AnyGame } from '../core/game';
import { formatNextSwitch, nextUtcMidnight } from '../core/day-change';
import { formatResult } from '../core/result';
import { createRng, dailySeed } from '../core/seed';
import { games } from '../games';
import { CATALOG } from '../games/sprint/logic';
import { CATALOG_EN } from '../games/sprint/catalog-en';
import { firstWord } from '../games/sprint/logic';
import { buildGate, buildPresentation, explanation, tagline } from '../orqea/gate';
import { buildConsent } from '../orqea/consent';
import { mountOrqeaUi } from '../orqea/ui';
import { setConnection } from '../orqea/connection';
import { BADGE_INFO, BADGE_ORDER, badgeLabel, daysLeftText, memberBadgesText, monthName, newBadgesAnnouncement, scoringText, seasonHeading } from '../social/season';
import { genreOf } from '../ui/programme';
import { legalPages, legalSummary, legalTitle } from '../ui/legal';
import { FRENCH_ACCENTS, FRENCH_WORDS } from './french-detector';
import { applyLang } from './dom';
import { getLang, setLang, t } from './index';

const frenchIn = (text: string): string | null => {
  const m = FRENCH_ACCENTS.exec(text) ?? FRENCH_WORDS.exec(text);
  return m ? `« ${m[0]} » dans « ${text.slice(0, 120)} »` : null;
};

/** Tout le texte visible et accessible d'un nœud : contenu, aria-label, title, placeholder. */
function allText(root: ParentNode): string {
  const parts: string[] = [];
  const walk = (n: Node): void => {
    if (n.nodeType === 3) parts.push(n.textContent ?? '');
    if (n instanceof Element) {
      for (const a of ['aria-label', 'title', 'placeholder']) {
        const v = n.getAttribute(a);
        if (v) parts.push(v);
      }
    }
    n.childNodes.forEach(walk);
  };
  root.childNodes.forEach(walk);
  return parts.join('\n');
}

beforeEach(() => setLang('en', false));
afterEach(() => {
  setLang('fr', false);
  setConnection(null);
  document.body.replaceChildren();
});

describe('mode anglais : accueil, notice, écran sans session', () => {
  it('présentation, genres et écran sans session', () => {
    const meta = games.map((g) => ({ id: g.id, name: g.name }));
    const about = buildPresentation(meta, document);
    const gate = buildGate('https://app.orqea.example');
    const text = [allText(about as HTMLElement), ...gate.map(allText), tagline(), explanation(), ...games.map((g) => genreOf(g.id))].join('\n');
    expect(frenchIn(text)).toBeNull();
    expect(text).toContain('Open Orqea');
    expect(text).toContain('10 games to discover');
  });

  it('notice de première connexion : texte de référence français (lang="fr") sous un résumé anglais, boutons anglais', () => {
    const view = buildConsent({ onAccept: () => undefined, onRefuse: () => undefined });
    const [article, linkP, actions] = view.nodes as [HTMLElement, HTMLElement, HTMLElement];
    const summary = article.querySelector('.legal-summary') as HTMLElement;
    const reference = article.querySelector('[lang="fr"]') as HTMLElement;
    expect(frenchIn(allText(summary))).toBeNull();
    expect(summary.lang).toBe('en');
    expect(summary.compareDocumentPosition(reference) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(reference.textContent).toContain('Avant de jouer : vos données dans Interlude');
    expect(reference.textContent).toContain('12 mois');
    expect(linkP.querySelector('a')?.lang).toBe('fr');
    const text = allText(actions);
    expect(frenchIn(text)).toBeNull();
    expect(text).toContain('I accept');
    expect(text).toContain('Decline and leave');
  });

  it('overlay des agents Orqea', () => {
    document.body.append(document.createElement('main'));
    const ui = mountOrqeaUi();
    setConnection({ kind: 'server', user: { id: 'u', displayName: 'Alice' }, team: { id: 't', name: 'E' }, consent: { version: 1, accepted: true } });
    ui.setProgress([{ id: 'a', title: 'Build', progress: 0.5 }]);
    ui.toast({ title: 'Build' });
    const text = allText(document.body);
    expect(frenchIn(text)).toBeNull();
    expect(text).toContain('Connected via Orqea: Alice');
    expect(text).toContain('1 task in progress');
    expect(text).toContain('Task completed: Build');
    ui.destroy();
  });

  it('pages légales : titre et résumé anglais, texte français conservé', () => {
    for (const page of legalPages) {
      expect(frenchIn(legalTitle(page, 'en')), page.slug).toBeNull();
      const summary = legalSummary(page, 'en');
      expect(summary, page.slug).not.toBeNull();
      expect(frenchIn(summary as string), page.slug).toBeNull();
      expect(legalSummary(page, 'fr')).toBeNull();
    }
  });

  it('document : lang, lien d’évitement et description', () => {
    document.head.innerHTML = '<meta name="description" content="x">';
    document.body.innerHTML = '<a class="skip" href="#app">Aller au contenu</a>';
    applyLang(document);
    expect(document.documentElement.lang).toBe('en');
    expect(document.querySelector('.skip')?.textContent).toBe('Skip to content');
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(t('app.description'));
    expect(frenchIn(t('app.description'))).toBeNull();
    setLang('fr', false);
    applyLang(document);
    expect(document.documentElement.lang).toBe('fr');
    expect(document.querySelector('.skip')?.textContent).toBe('Aller au contenu');
    expect(getLang()).toBe('fr');
  });
});

describe('mode anglais : résultats, partage, saison', () => {
  it('texte de partage', () => {
    const day = '2026-12-09';
    expect(formatResult({ gameName: 'Pausa', day, timeMs: 102_000, streak: 3 })).toBe('Interlude · Pausa · 2026-12-09 · 1:42 · 🔥3');
    expect(formatResult({ gameName: 'Sprint', day, timeMs: 5000, relaxed: true })).toBe('Interlude · Sprint · 2026-12-09 · 0:05 · relaxed');
    expect(formatResult({ gameName: 'Focus', day, timeMs: 0, failed: true, relaxed: true })).toBe('Interlude · Focus · 2026-12-09 · ✕ · relaxed');
  });

  it('heure du prochain puzzle', () => {
    const text = formatNextSwitch(new Date('2026-12-09T10:00:00Z'), 'en-GB', 'UTC');
    expect(text).toBe('Next puzzle at 00:00 (local time)');
    expect(nextUtcMidnight(new Date('2026-12-09T10:00:00Z')).toISOString()).toBe('2026-12-10T00:00:00.000Z');
  });

  it('saison, badges et annonce', () => {
    expect(monthName('2026-12')).toBe('December 2026');
    expect(daysLeftText(0)).toBe('last day of the season');
    expect(daysLeftText(1)).toBe('1 day left');
    expect(daysLeftText(5)).toBe('5 days left');
    const lines = [
      seasonHeading({ id: '2026-12', daysLeft: 3 } as Parameters<typeof seasonHeading>[0]),
      scoringText({ first: 10, second: 7, third: 5, other: 2 }),
      newBadgesAnnouncement(['streak-7']),
      newBadgesAnnouncement(['streak-7', 'all-games']),
      memberBadgesText({ player: { id: 'u', displayName: 'A' }, badges: [] }),
      ...BADGE_ORDER.flatMap((id) => [BADGE_INFO[id].label, BADGE_INFO[id].hint, badgeLabel(id, undefined), badgeLabel(id, { id, earnedOn: '2026-12-07' })]),
    ];
    for (const l of lines) expect(frenchIn(l), l).toBeNull();
    expect(lines[0]).toBe('Season of December 2026, 3 days left');
    expect(lines[2]).toBe('New badge earned: 7-day streak.');
  });
});

describe('mode anglais : les 10 jeux', () => {
  /** Les mots des puzzles de Sidequest et de Relais sont français : on ne contrôle que le texte de l'interface. */
  function interfaceText(game: AnyGame, container: HTMLElement): string {
    const clone = container.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.relais-intro strong, .relais-chain, .sq-history, .sq-bounds, .sq-kb').forEach((n) => n.remove());
    return allText(clone);
  }

  it.each(games.map((g) => [g.id, g] as const))('%s : règle, étiquettes et boutons en anglais', (_id, game) => {
    const container = document.createElement('div');
    document.body.append(container);
    const puzzle: unknown = game.generate(createRng(dailySeed(game.id, '2026-12-09')));
    const instance = game.mount(container, puzzle, { onMove: () => undefined, onSolved: () => undefined, onState: () => undefined });
    const text = interfaceText(game, container);
    expect(text.length).toBeGreaterThan(40);
    expect(frenchIn(text), game.id).toBeNull();
    instance.destroy();
  });

  it.each(['sprint', 'cadence'])('%s en mode détendu : texte anglais', (id) => {
    const game = games.find((g) => g.id === id) as AnyGame;
    const container = document.createElement('div');
    const puzzle: unknown = game.generate(createRng(dailySeed(id, '2026-12-09')));
    game.mount(container, puzzle, { onMove: () => undefined, onSolved: () => undefined }, { mode: 'relaxed' });
    expect(frenchIn(allText(container))).toBeNull();
    expect(allText(container)).toContain('Relaxed mode');
  });

  it('Sprint : les cartes anglaises suivent le catalogue français et désignent une seule colonne', () => {
    expect(CATALOG_EN).toHaveLength(CATALOG.length);
    const cues: Record<string, readonly string[]> = {
      bug: ['fix', 'regression', 'crash', 'repair'],
      feature: ['add', 'create', 'allow', 'integrate'],
      doc: ['document', 'write', 'describe', 'illustrate'],
    };
    CATALOG.forEach((card, i) => {
      const text = CATALOG_EN[i] as string;
      const word = firstWord(text).replace(':', '');
      const columns = Object.entries(cues).filter(([, list]) => list.includes(word));
      expect(columns.map(([c]) => c), text).toEqual([card.column]);
      expect(frenchIn(text), text).toBeNull();
    });
  });

  it('Pausa et Relais : messages de logique en anglais', async () => {
    const { validateStep } = await import('../games/relais/logic');
    expect(validateStep('PAIN', 'PAI')).toBe('Enter a 4-letter word.');
    expect(validateStep('PAIN', 'MAIL')).toBe('Change exactly one letter.');
    expect(validateStep('PAIN', 'PAIZ')).toBe('“PAIZ” is not in the dictionary.');
  });
});
