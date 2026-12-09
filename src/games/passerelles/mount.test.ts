// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { passerellesGame } from './index';
import { type PasserellesPuzzle, solve } from './logic';

// Carré de quatre îlots à 2 ponts : liaisons 0-1, 0-2, 1-3, 2-3 (ordre de `edgesOf`), solution unique : un pont partout.
const square: PasserellesPuzzle = {
  size: 5,
  islands: [
    { cell: 0, count: 2 },
    { cell: 4, count: 2 },
    { cell: 20, count: 2 },
    { cell: 24, count: 2 },
  ],
};
// Deux liaisons qui se croisent : 0-3 (colonne 1) et 1-2 (ligne 1).
const crossing: PasserellesPuzzle = {
  size: 4,
  islands: [
    { cell: 1, count: 1 },
    { cell: 4, count: 1 },
    { cell: 7, count: 1 },
    { cell: 13, count: 1 },
  ],
};

function setup(puzzle: PasserellesPuzzle = square, resume?: unknown) {
  const container = document.createElement('div');
  document.body.append(container);
  const cb = { onMove: vi.fn(), onSolved: vi.fn(), onState: vi.fn() };
  const instance = passerellesGame.mount(container, puzzle, cb, { resume });
  const isl = (i: number) => container.querySelectorAll<HTMLButtonElement>('.pass-island')[i] as HTMLButtonElement;
  const lines = () => container.querySelectorAll('.pass-bridge').length;
  const status = () => container.querySelector('[role="status"]')?.textContent ?? '';
  const key = (i: number, k: string) => isl(i).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  return { container, cb, instance, isl, lines, status, key };
}

afterEach(() => document.body.replaceChildren());

describe('mount Passerelles', () => {
  it('le plan de test a une solution unique', () => {
    expect(solve(square, 2)).toBe(1);
  });

  it('structure : groupe étiqueté, îlots numérotés, SVG décoratif', () => {
    const { container, isl } = setup();
    expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toContain('4 îlots');
    expect(container.querySelectorAll('.pass-island')).toHaveLength(4);
    expect(isl(0).textContent).toBe('2');
    expect(isl(0).getAttribute('aria-label')).toContain('ligne 1, colonne 1');
    expect(isl(0).getAttribute('aria-label')).toContain('2 ponts');
    expect(isl(0).getAttribute('aria-label')).toContain('2 à poser');
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('îlot puis voisin : 0 -> 1 -> 2 -> 0 ponts, la sélection reste', () => {
    const { isl, cb, lines } = setup();
    isl(0).click();
    expect(isl(0).getAttribute('aria-pressed')).toBe('true');
    isl(1).click();
    expect(lines()).toBe(1);
    isl(1).click();
    expect(lines()).toBe(2); // pont double : deux traits
    isl(1).click();
    expect(lines()).toBe(0);
    expect(cb.onMove).toHaveBeenCalledTimes(3);
    expect(cb.onState).toHaveBeenLastCalledWith({ bridges: [0, 0, 0, 0], actions: [0, 0, 0] });
  });

  it('un îlot complet est marqué, un îlot en excès aussi', () => {
    const { isl } = setup();
    isl(0).click();
    isl(1).click();
    isl(1).click();
    expect(isl(0).dataset['state']).toBe('done');
    expect(isl(1).dataset['state']).toBe('done');
    expect(isl(0).getAttribute('aria-label')).toContain('complet');
    isl(2).click(); // 2 est voisin de 0 : pont 0-2
    expect(isl(0).dataset['state']).toBe('over');
    expect(isl(0).getAttribute('aria-label')).toContain('1 en trop');
  });

  it('un îlot non voisin déplace la sélection, sans pont', () => {
    const { isl, cb, status } = setup();
    isl(1).click();
    isl(2).click(); // 1 et 2 sont en diagonale : pas de liaison
    expect(cb.onMove).not.toHaveBeenCalled();
    expect(isl(2).getAttribute('aria-pressed')).toBe('true');
    expect(isl(1).getAttribute('aria-pressed')).toBe('false');
    expect(status()).toContain('sélection déplacée');
    isl(2).click();
    expect(isl(2).getAttribute('aria-pressed')).toBe('false');
  });

  it('un pont qui en croise un autre est refusé avec un message', () => {
    const { isl, cb, status, lines } = setup(crossing);
    isl(1).click();
    isl(2).click();
    expect(lines()).toBe(1);
    isl(0).click(); // non voisin de 1 : sélectionne 0
    isl(3).click();
    expect(lines()).toBe(1);
    expect(cb.onMove).toHaveBeenCalledTimes(1);
    expect(status()).toContain('croiserait');
  });

  it('clavier : les flèches déplacent le focus, Espace sélectionne, une flèche pose le pont, Échap désélectionne', () => {
    const { isl, cb, key, lines } = setup();
    isl(0).focus();
    key(0, 'ArrowRight');
    expect(document.activeElement).toBe(isl(1));
    key(1, 'ArrowLeft');
    expect(document.activeElement).toBe(isl(0));
    key(0, 'ArrowUp'); // rien au-dessus
    expect(document.activeElement).toBe(isl(0));
    isl(0).click(); // Espace / Entrée déclenchent le clic natif
    key(0, 'ArrowRight');
    expect(lines()).toBe(1);
    expect(document.activeElement).toBe(isl(0));
    key(0, 'ArrowDown');
    expect(lines()).toBe(2);
    expect(cb.onMove).toHaveBeenCalledTimes(2);
    key(0, 'Escape');
    expect(isl(0).getAttribute('aria-pressed')).toBe('false');
    key(0, 'ArrowRight'); // plus de sélection : déplacement du focus seulement
    expect(lines()).toBe(2);
    expect(document.activeElement).toBe(isl(1));
  });

  it('roving tabindex : un seul îlot dans l\'ordre de tabulation', () => {
    const { isl } = setup();
    expect([0, 1, 2, 3].map((i) => isl(i).tabIndex)).toEqual([0, -1, -1, -1]);
    isl(2).focus();
    expect([0, 1, 2, 3].map((i) => isl(i).tabIndex)).toEqual([-1, -1, 0, -1]);
  });

  /** Pose le plan résolu : un pont sur chaque côté du carré. */
  function solveSquare(h: ReturnType<typeof setup>): void {
    for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3]] as const) {
      h.key(a, 'Escape');
      h.isl(a).click();
      h.isl(b).click();
      h.isl(a).click(); // désélection
    }
  }

  it('résolution : onSolved, coups, plus d\'action après', () => {
    const h = setup();
    solveSquare(h);
    expect(h.cb.onSolved).toHaveBeenCalledTimes(1);
    expect(h.cb.onMove).toHaveBeenCalledTimes(4);
    expect(h.status()).toContain('Bravo');
    expect(h.cb.onState).toHaveBeenLastCalledWith({ bridges: [1, 1, 1, 1], actions: [0, 1, 2, 3] });
    h.isl(0).click();
    h.isl(1).click();
    expect(h.cb.onMove).toHaveBeenCalledTimes(4);
  });

  it('recommencer efface les ponts, enregistré dans le journal, sans compter comme coup', () => {
    const { container, isl, cb, lines } = setup();
    const reset = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Recommencer') as HTMLButtonElement;
    expect(reset.disabled).toBe(true);
    isl(0).click();
    isl(1).click();
    expect(reset.disabled).toBe(false);
    reset.click();
    expect(lines()).toBe(0);
    expect(cb.onMove).toHaveBeenCalledTimes(1);
    expect(cb.onState).toHaveBeenLastCalledWith({ bridges: [0, 0, 0, 0], actions: [0, -1] });
  });

  it('reprise : le journal est rejoué ; un journal invalide repart de zéro ; un état résolu est signalé', () => {
    const a = setup(square, { actions: [0, 0, 1] });
    expect(a.lines()).toBe(3);
    document.body.replaceChildren();
    for (const bad of [{ actions: [9] }, { actions: ['x'] }, { path: [] }, null, 'oui']) {
      expect(setup(square, bad).lines()).toBe(0);
      document.body.replaceChildren();
    }
    const done = setup(square, { actions: [0, 1, 2, 3] });
    expect(done.cb.onSolved).toHaveBeenCalledTimes(1);
  });

  it('destroy vide le conteneur', () => {
    const { container, instance } = setup();
    instance.destroy();
    expect(container.childElementCount).toBe(0);
  });
});
