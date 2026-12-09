import type { GameDefinition } from '../../core/game';
import './pausa.css';
import { findConflicts, generate, isSolved, replayClicks, solve, type PausaPuzzle } from './logic';

/** Case : 0 vide, 1 croix (marque), 2 pièce. */
type Mark = 0 | 1 | 2;
export interface PausaState {
  marks: Mark[];
  /** Journal des clics (indices de cases) : le serveur le rejoue pour vérifier la grille et compter les coups. */
  clicks: number[];
}

const HUES = [210, 35, 130, 330, 55, 270, 175, 0, 100];
const GLYPH = ['', '✕', '☕'];
const LABEL = ['vide', 'marque', 'pause'];
/** Trames CSS par zone, pour ne pas dépendre de la couleur seule. */
const PATTERNS = [
  'none',
  'repeating-linear-gradient(45deg, rgb(0 0 0 / 0.12) 0 2px, transparent 2px 7px)',
  'radial-gradient(rgb(0 0 0 / 0.2) 1.5px, transparent 1.6px)',
  'repeating-linear-gradient(-45deg, rgb(0 0 0 / 0.12) 0 2px, transparent 2px 7px)',
  'repeating-linear-gradient(0deg, rgb(0 0 0 / 0.12) 0 2px, transparent 2px 7px)',
  'repeating-linear-gradient(90deg, rgb(0 0 0 / 0.12) 0 2px, transparent 2px 7px)',
  'linear-gradient(rgb(0 0 0 / 0.12) 1px, transparent 1px), linear-gradient(90deg, rgb(0 0 0 / 0.12) 1px, transparent 1px)',
  'radial-gradient(rgb(0 0 0 / 0.2) 1px, transparent 1.1px)',
  'repeating-linear-gradient(45deg, rgb(0 0 0 / 0.08) 0 6px, transparent 6px 12px)',
];

/** Reprise : le journal de clics est rejoué ; sans journal valide, la partie repart de zéro. */
function parseResume(puzzle: PausaPuzzle, resume: unknown): { marks: Mark[]; clicks: number[] } {
  const clicks = (resume as Partial<PausaState> | undefined)?.clicks;
  if (Array.isArray(clicks) && clicks.every((c) => Number.isInteger(c))) {
    const marks = replayClicks(puzzle, clicks as number[]);
    if (marks) return { marks: marks as Mark[], clicks: [...(clicks as number[])] };
  }
  return { marks: new Array<Mark>(puzzle.size * puzzle.size).fill(0), clicks: [] };
}

export const pausaGame: GameDefinition<PausaPuzzle, PausaState> = {
  id: 'pausa',
  name: 'Pausa',
  icon: '☕',
  generate: (rng) => generate(rng),
  solve,
  mount(container, puzzle, callbacks, options) {
    const { size, zones } = puzzle;
    const { marks, clicks } = parseResume(puzzle, options?.resume);
    let solved = false;
    let active = 0;

    const help = document.createElement('p');
    help.className = 'pausa-help';
    help.textContent =
      `Placez ${size} pauses ☕ : une par ligne, une par colonne et une par zone colorée. ` +
      'Deux pauses ne se touchent jamais, même en diagonale. ' +
      'Flèches pour se déplacer, Espace pour alterner vide, croix, pause.';
    const grid = document.createElement('div');
    grid.className = 'pausa-grid';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', `Grille Pausa ${size} par ${size}`);
    grid.style.setProperty('--n', String(size));
    const status = document.createElement('p');
    status.className = 'pausa-status';
    status.setAttribute('role', 'status');

    const pieces = (): number[] => {
      const out: number[] = [];
      marks.forEach((m, i) => {
        if (m === 2) out.push(i);
      });
      return out;
    };

    const cells: HTMLButtonElement[] = [];

    const refresh = (): void => {
      const conflicts = findConflicts(puzzle, pieces());
      cells.forEach((cell, i) => {
        const m = marks[i] as Mark;
        const r = Math.floor(i / size) + 1;
        const c = (i % size) + 1;
        (cell.querySelector('.glyph') as HTMLElement).textContent = GLYPH[m] as string;
        cell.classList.toggle('has-piece', m === 2);
        cell.classList.toggle('cross', m === 1);
        const bad = conflicts.has(i);
        cell.classList.toggle('conflict', bad);
        cell.setAttribute(
          'aria-label',
          `Ligne ${r}, colonne ${c}, zone ${(zones[i] as number) + 1} : ${LABEL[m]}${bad ? ', en conflit' : ''}`,
        );
      });
      if (!solved) {
        status.textContent = `${pieces().length} / ${size} pauses${conflicts.size > 0 ? ' · conflit signalé' : ''}`;
      }
    };

    /** Roving tabindex : une seule case à 0, Tab y ramène. */
    const setActive = (i: number): void => {
      (cells[active] as HTMLButtonElement).tabIndex = -1;
      active = i;
      (cells[i] as HTMLButtonElement).tabIndex = 0;
    };
    const moveFocus = (i: number): void => {
      setActive(i);
      (cells[i] as HTMLButtonElement).focus();
    };

    for (let i = 0; i < size * size; i++) {
      const r = Math.floor(i / size);
      const c = i % size;
      const z = zones[i] as number;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pausa-cell';
      b.style.setProperty('--h', String(HUES[z % HUES.length]));
      b.style.setProperty('--pattern', PATTERNS[z % PATTERNS.length] as string);
      if (r === 0 || zones[i - size] !== z) b.classList.add('b-top');
      if (c === 0 || zones[i - 1] !== z) b.classList.add('b-left');
      const id = document.createElement('span');
      id.className = 'zone-id';
      id.setAttribute('aria-hidden', 'true');
      id.textContent = String(z + 1);
      const glyph = document.createElement('span');
      glyph.className = 'glyph';
      glyph.setAttribute('aria-hidden', 'true');
      b.append(id, glyph);
      b.tabIndex = i === active ? 0 : -1;
      // Espace et Entrée déclenchent nativement `click` sur un bouton.
      b.addEventListener('click', () => {
        if (solved) return;
        setActive(i);
        marks[i] = (((marks[i] as number) + 1) % 3) as Mark;
        clicks.push(i);
        callbacks.onMove();
        refresh();
        callbacks.onState?.({ marks: [...marks], clicks: [...clicks] } satisfies PausaState);
        if (isSolved(puzzle, pieces())) {
          solved = true;
          status.textContent = 'Bravo, pause bien méritée !';
          callbacks.onSolved();
        }
      });
      b.addEventListener('keydown', (e) => {
        const dr = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        const dc = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (dr === 0 && dc === 0) return;
        e.preventDefault();
        const nr = Math.min(size - 1, Math.max(0, r + dr));
        const nc = Math.min(size - 1, Math.max(0, c + dc));
        moveFocus(nr * size + nc);
      });
      cells.push(b);
      grid.appendChild(b);
    }

    solved = isSolved(puzzle, pieces());
    refresh();
    if (solved) {
      status.textContent = 'Bravo, pause bien méritée !';
      callbacks.onSolved();
    }
    container.append(help, grid, status);
    return { destroy: () => container.replaceChildren() };
  },
};
