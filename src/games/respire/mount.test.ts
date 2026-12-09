// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { respireGame } from './index';
import { type RespirePuzzle, solve } from './logic';

// 3x3 : repères 1 (haut gauche), 2 (bas gauche), 3 (centre), 4 (bas droite) ; solution unique vérifiée plus bas.
const puzzle: RespirePuzzle = { size: 3, numbers: [1, 0, 0, 0, 3, 0, 2, 0, 4] };
const SOLUTION = [0, 3, 6, 7, 4, 1, 2, 5, 8];

function setup(resume?: unknown) {
  const container = document.createElement('div');
  document.body.append(container);
  const cb = { onMove: vi.fn(), onSolved: vi.fn(), onState: vi.fn() };
  const instance = respireGame.mount(container, puzzle, cb, { resume });
  const cell = (i: number) => container.querySelectorAll<HTMLButtonElement>('.respire-cell')[i] as HTMLButtonElement;
  const status = () => container.querySelector('[role="status"]')?.textContent ?? '';
  const key = (i: number, k: string) => cell(i).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  return { container, cb, instance, cell, status, key };
}

afterEach(() => document.body.replaceChildren());

describe('mount Respire', () => {
  it('le puzzle de test a bien une solution unique', () => {
    expect(solve(puzzle, 2)).toBe(1);
  });

  it('structure ARIA et roving tabindex', () => {
    const { container, cell } = setup();
    expect(container.querySelector('[role="grid"]')).not.toBeNull();
    expect(container.querySelectorAll('[role="row"]')).toHaveLength(3);
    expect(container.querySelectorAll('[role="gridcell"]')).toHaveLength(9);
    expect(cell(0).tabIndex).toBe(0); // la case 1 porte le focus
    expect(cell(1).tabIndex).toBe(-1);
    expect(cell(0).getAttribute('aria-label')).toContain('numéro 1');
  });

  it('le tracé démarre sur 1 uniquement', () => {
    const { cell, cb, status } = setup();
    cell(1).click();
    expect(cb.onMove).not.toHaveBeenCalled();
    expect(status()).toContain('case 1');
    cell(0).click();
    expect(cb.onMove).toHaveBeenCalledTimes(1);
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0] }));
  });

  it('clic : prolonger, refuser le non-adjacent et les numéros hors ordre, revenir en arrière', () => {
    const { cell, cb, status } = setup();
    cell(0).click();
    cell(8).click(); // non adjacent
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0] }));
    cell(3).click();
    cell(4).click(); // le 3 avant le 2
    expect(status()).toContain('numéro 2');
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0, 3] }));
    cell(6).click();
    cell(7).click();
    cell(8).click(); // le 4 avant le 3
    expect(status()).toContain('numéro 3');
    cell(4).click();
    cell(5).click();
    cell(8).click(); // le 4 termine le tracé : cases restantes
    expect(status()).toContain('termine');
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0, 3, 6, 7, 4, 5] }));
    cell(3).click(); // retour en arrière sur une case antérieure
    expect(cb.onState).toHaveBeenLastCalledWith({ path: [0, 3], actions: [0, 3, 6, 7, 4, 5, 3] });
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0, 3] }));
    expect(cell(4).dataset.path).toBe('false');
  });

  it('clavier : clic clavier sur le 1, flèches depuis l’extrémité, Retour arrière, reset', () => {
    const { cell, cb, key, container } = setup();
    cell(0).focus();
    cell(0).click(); // clic clavier (detail 0)
    key(0, 'ArrowDown');
    expect(document.activeElement).toBe(cell(3));
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0, 3] }));
    key(3, 'ArrowUp'); // reculer
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0] }));
    key(0, 'ArrowDown');
    key(3, 'Backspace');
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0] }));
    key(0, 'ArrowLeft'); // bord : rien
    key(0, 'ArrowDown');
    key(3, 'ArrowRight'); // le 3 avant le 2 : refusé
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0, 3] }));
    key(3, 'ArrowDown');
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0, 3, 6] }));
    // Hors extrémité, une flèche ne fait que déplacer le focus.
    key(0, 'ArrowRight');
    expect(document.activeElement).toBe(cell(1));
    const reset = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Recommencer');
    (reset as HTMLButtonElement).click();
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [] }));
    expect(cell(0).dataset.path).toBe('false');
  });

  it('résolution : onSolved une fois, jeu verrouillé ensuite', () => {
    const { cell, cb, status } = setup();
    SOLUTION.forEach((i) => cell(i).click());
    expect(cb.onSolved).toHaveBeenCalledTimes(1);
    expect(cb.onMove).toHaveBeenCalledTimes(9);
    expect(status()).toContain('Bravo');
    cell(5).click();
    expect(cb.onMove).toHaveBeenCalledTimes(9);
  });

  it('reprise : tracé partiel restauré, onSolved non appelé', () => {
    const { cell, cb } = setup({ actions: [0, 3, 6] });
    expect(cell(6).dataset.head).toBe('true');
    expect(cell(3).dataset.path).toBe('true');
    expect(cb.onSolved).not.toHaveBeenCalled();
  });

  it('reprise : état résolu rappelle onSolved', () => {
    const { cb } = setup({ actions: SOLUTION });
    expect(cb.onSolved).toHaveBeenCalledTimes(1);
  });

  it('reprise : état invalide ignoré', () => {
    for (const bad of [null, 'x', { path: [4] }, { path: [0, 2] }, { path: 'a' }, { path: [0, 0] }]) {
      const { cell } = setup(bad);
      expect(cell(0).dataset.path).toBe('false');
      document.body.replaceChildren();
    }
  });

  it('destroy vide le conteneur', () => {
    const { container, instance } = setup();
    instance.destroy();
    expect(container.childElementCount).toBe(0);
  });
});

describe('mount Respire : pauses et virages', () => {
  // 3x3 : repères 1 (haut gauche) et 2 (bas droite) ; la case du haut au milieu est une pause.
  const withPause: RespirePuzzle = { size: 3, numbers: [1, 0, 0, 0, 0, 0, 0, 0, 2], kinds: [0, 1, 0, 0, 0, 0, 0, 0, 0] };

  it('affiche la contrainte, la décrit et refuse de tourner sur une pause', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const cb = { onMove: vi.fn(), onSolved: vi.fn(), onState: vi.fn() };
    respireGame.mount(container, withPause, cb);
    const cell = (i: number) => container.querySelectorAll<HTMLButtonElement>('.respire-cell')[i] as HTMLButtonElement;
    expect(cell(1).querySelector('.respire-kind-pause .pc-pause svg')).not.toBeNull();
    expect(cell(1).getAttribute('aria-label')).toContain('pause');
    cell(0).click();
    cell(1).click();
    cell(4).click(); // tourne sur la pause : refusé
    expect(container.querySelector('[role="status"]')?.textContent).toContain('pause');
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0, 1] }));
    cell(2).click(); // tout droit
    expect(cb.onState).toHaveBeenLastCalledWith(expect.objectContaining({ path: [0, 1, 2] }));
    container.remove();
  });
});
