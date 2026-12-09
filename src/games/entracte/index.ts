import type { GameDefinition } from '../../core/game';
import './entracte.css';
import { type Cell, type EntractePuzzle, findErrors, generate, isSolved, replayClicks, solve } from './logic';

export type { Cell, EntractePuzzle } from './logic';
export { findErrors, generate, isSolved, solve, solveOne } from './logic';

const SYMBOLS: Record<Cell, string> = { [-1]: '', 0: '♩', 1: '♪' };
const LABELS: Record<Cell, string> = { [-1]: 'vide', 0: 'noire', 1: 'croche' };

export interface EntracteState {
  cells: Cell[];
  /** Journal des clics (indices de cases) : le serveur le rejoue pour vérifier la grille et compter les coups. */
  clicks: number[];
}

/** Reprise : le journal de clics est rejoué ; sans journal valide, la partie repart de zéro. */
function readResume(puzzle: EntractePuzzle, resume: unknown): { cells: Cell[]; clicks: number[] } {
  const clicks = (resume as Partial<EntracteState> | null | undefined)?.clicks;
  if (Array.isArray(clicks) && clicks.every((c) => Number.isInteger(c))) {
    const cells = replayClicks(puzzle, clicks as number[]);
    if (cells) return { cells, clicks: [...(clicks as number[])] };
  }
  return { cells: puzzle.cells.slice(), clicks: [] };
}

/** Chiffre de bordure : nombre de ♩ attendu (décoratif, voir le résumé et le nom des lignes). */
function clueEl(count: number): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = 'entracte-clue';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = `${count}♩`;
  return el;
}

export const entracteGame: GameDefinition<EntractePuzzle, EntracteState> = {
  id: 'entracte',
  name: 'Entracte',
  icon: '♩',
  generate: (rng) => generate(rng),
  solve: (puzzle, limit) => solve(puzzle, limit),
  mount(container, puzzle, callbacks, options) {
    const n = puzzle.size;
    const { rowCounts, colCounts } = puzzle;
    const { cells: state, clicks } = readResume(puzzle, options?.resume);
    let solved = false;

    const rule = document.createElement('p');
    rule.className = 'entracte-rule';
    rule.textContent =
      'Remplissez la portée avec des ♩ et des ♪ : jamais trois notes identiques de suite. ' +
      'Le chiffre en bordure donne le nombre exact de ♩ de la ligne ou de la colonne (il n’est pas forcément moitié-moitié).';
    const grid = document.createElement('div');
    grid.className = 'entracte-grid';
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', `Grille Entracte ${n} par ${n}`);
    grid.setAttribute('aria-rowcount', String(n));
    grid.setAttribute('aria-colcount', String(n));
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.className = 'entracte-rule';
    const board = document.createElement('div');
    board.className = 'entracte-board';
    board.style.setProperty('--n', String(n));
    const colClues = document.createElement('div');
    colClues.className = 'entracte-colclues';
    colClues.setAttribute('aria-hidden', 'true');
    for (const c of colCounts) colClues.append(clueEl(c));
    // Les bordures sont visuelles : les lecteurs d'écran les trouvent dans ce résumé et dans le nom de chaque ligne.
    const summary = document.createElement('p');
    summary.className = 'entracte-sr';
    summary.textContent = `Nombre de ♩ attendu par colonne : ${colCounts.join(', ')}.`;

    const buttons: HTMLButtonElement[] = [];
    let active = 0;

    const refresh = (): void => {
      const errors = findErrors(puzzle, state);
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
        ? 'Bravo, la partition est juste !'
        : errors.size > 0
          ? 'Une règle n’est pas respectée (cases surlignées).'
          : '';
    };

    const cycle = (i: number): void => {
      if (solved || puzzle.cells[i] !== -1) return;
      const cur = state[i] as Cell;
      state[i] = (cur === -1 ? 0 : cur === 0 ? 1 : -1) as Cell;
      clicks.push(i);
      callbacks.onMove();
      solved = isSolved(puzzle, state);
      refresh();
      callbacks.onState?.({ cells: state.slice(), clicks: [...clicks] } satisfies EntracteState);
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
        const want = rowCounts[Math.floor(i / n)] as number;
        row.setAttribute('aria-label', `Ligne ${Math.floor(i / n) + 1} : ${want} ♩ attendu${want > 1 ? 's' : ''}`);
        row.append(clueEl(want));
        grid.appendChild(row);
      }
      const cellEl = document.createElement('div');
      cellEl.className = 'entracte-gridcell';
      cellEl.setAttribute('role', 'gridcell');
      cellEl.appendChild(b);
      row?.appendChild(cellEl);
    }

    board.append(colClues, grid);
    container.append(rule, board, summary, status);
    solved = isSolved(puzzle, state);
    refresh();
    // Un état repris déjà résolu : on le signale ; le socle ignore le doublon (recordSolvedDay est idempotent par jour).
    if (solved) callbacks.onSolved();
    return { destroy: () => container.replaceChildren() };
  },
};
