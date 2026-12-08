import type { GameDefinition } from '../../core/game';
import './entracte.css';
import { type Cell, type EntractePuzzle, findErrors, generate, isSolved, solve } from './logic';

export type { Cell, EntractePuzzle } from './logic';
export { findErrors, generate, isSolved, solve, solveOne } from './logic';

const SYMBOLS: Record<Cell, string> = { [-1]: '', 0: '☀', 1: '☾' };
const LABELS: Record<Cell, string> = { [-1]: 'vide', 0: 'soleil', 1: 'lune' };

function isCellArray(v: unknown, len: number): v is Cell[] {
  return Array.isArray(v) && v.length === len && v.every((x) => x === -1 || x === 0 || x === 1);
}

export const entracteGame: GameDefinition<EntractePuzzle, Cell[]> = {
  id: 'entracte',
  name: 'Entracte',
  icon: '☀️',
  generate: (rng) => generate(rng),
  solve: (puzzle, limit) => solve(puzzle, limit),
  mount(container, puzzle, callbacks, options) {
    const n = puzzle.size;
    const resume = options?.resume;
    const state: Cell[] = isCellArray(resume, n * n)
      ? resume.map((v, i) => (puzzle.cells[i] !== -1 ? (puzzle.cells[i] as Cell) : v))
      : puzzle.cells.slice();
    let solved = false;

    const rule = document.createElement('p');
    rule.className = 'entracte-rule';
    rule.textContent =
      'Remplissez avec ☀ et ☾ : jamais trois identiques de suite, autant de chaque par ligne et par colonne, aucune ligne ni colonne en double.';
    const grid = document.createElement('div');
    grid.className = 'entracte-grid';
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', `Grille Entracte ${n} par ${n}`);
    grid.setAttribute('aria-rowcount', String(n));
    grid.setAttribute('aria-colcount', String(n));
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.className = 'entracte-rule';

    const buttons: HTMLButtonElement[] = [];
    let active = 0;

    const refresh = (): void => {
      const errors = findErrors(state, n);
      buttons.forEach((b, i) => {
        const v = state[i] as Cell;
        const fixed = puzzle.cells[i] !== -1;
        b.textContent = SYMBOLS[v];
        b.dataset.fixed = String(fixed);
        b.dataset.error = String(errors.has(i));
        b.setAttribute('aria-disabled', String(fixed || solved));
        b.setAttribute(
          'aria-label',
          `Ligne ${Math.floor(i / n) + 1}, colonne ${(i % n) + 1} : ${LABELS[v]}${fixed ? ' (indice)' : ''}${errors.has(i) ? ', erreur' : ''}`,
        );
        b.tabIndex = i === active ? 0 : -1;
      });
      status.textContent = solved
        ? 'Bravo !'
        : errors.size > 0
          ? 'Une règle n’est pas respectée (cases surlignées).'
          : '';
    };

    const cycle = (i: number): void => {
      if (solved || puzzle.cells[i] !== -1) return;
      const cur = state[i] as Cell;
      state[i] = (cur === -1 ? 0 : cur === 0 ? 1 : -1) as Cell;
      callbacks.onMove();
      solved = isSolved(state, n);
      refresh();
      callbacks.onState?.(state.slice());
      if (solved) callbacks.onSolved();
    };

    let row: HTMLDivElement | null = null;
    for (let i = 0; i < n * n; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn entracte-cell';
      // Espace/Entrée déclenchent nativement le clic d'un bouton.
      b.addEventListener('click', () => {
        active = i;
        cycle(i);
      });
      b.addEventListener('focus', () => {
        active = i;
        buttons.forEach((x, k) => (x.tabIndex = k === i ? 0 : -1));
      });
      b.addEventListener('keydown', (e) => {
        const r = Math.floor(i / n);
        const c = i % n;
        let t = -1;
        if (e.key === 'ArrowRight') t = r * n + Math.min(n - 1, c + 1);
        else if (e.key === 'ArrowLeft') t = r * n + Math.max(0, c - 1);
        else if (e.key === 'ArrowDown') t = Math.min(n - 1, r + 1) * n + c;
        else if (e.key === 'ArrowUp') t = Math.max(0, r - 1) * n + c;
        if (t >= 0) {
          e.preventDefault();
          buttons[t]?.focus();
        }
      });
      buttons.push(b);
      const c = i % n;
      if (c === 0) {
        row = document.createElement('div');
        row.className = 'entracte-row';
        row.setAttribute('role', 'row');
        grid.appendChild(row);
      }
      const cellEl = document.createElement('div');
      cellEl.className = 'entracte-gridcell';
      cellEl.setAttribute('role', 'gridcell');
      cellEl.appendChild(b);
      row?.appendChild(cellEl);
    }

    container.append(rule, grid, status);
    solved = isSolved(state, n);
    refresh();
    // Un état repris déjà résolu : on le signale ; le socle ignore le doublon (recordSolvedDay est idempotent par jour).
    if (solved) callbacks.onSolved();
    return { destroy: () => container.replaceChildren() };
  },
};
