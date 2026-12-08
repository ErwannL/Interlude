import type { GameDefinition } from '../../core/game';
import { GRID, SYMBOLS, flip, initialState, isValidLayout, resolveMismatch } from './logic';
import type { FocusPuzzle, FocusState } from './logic';

export type { FocusPuzzle } from './logic';

const MISMATCH_DELAY_MS = 800;

interface FocusSave {
  matched: number[];
  moves: number;
}

function parseSave(raw: unknown): FocusSave | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { matched, moves } = raw as Partial<FocusSave>;
  if (!Array.isArray(matched) || typeof moves !== 'number') return null;
  return { matched: matched.filter((n): n is number => typeof n === 'number'), moves };
}

export const focusGame: GameDefinition<FocusPuzzle, FocusState> = {
  id: 'focus',
  name: 'Focus',
  icon: '🎯',
  generate(rng) {
    const chosen = rng.shuffle(SYMBOLS).slice(0, 8);
    return { cards: rng.shuffle([...chosen, ...chosen]) };
  },
  solve: (puzzle) => (isValidLayout(puzzle) ? 1 : 0),
  mount(container, puzzle, callbacks, options) {
    const save = parseSave(options?.resume);
    let state = initialState(puzzle, save?.matched, save?.moves);
    let timeout: number | undefined;

    const grid = document.createElement('div');
    grid.className = 'focus-grid';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Cartes mémoire');
    const live = document.createElement('p');
    live.className = 'focus-live';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');

    const buttons: HTMLButtonElement[] = puzzle.cards.map((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'focus-card';
      b.tabIndex = i === 0 ? 0 : -1;
      b.addEventListener('click', () => onFlip(i));
      b.addEventListener('keydown', (e) => onKey(e, i));
      grid.appendChild(b);
      return b;
    });

    const paint = (): void => {
      buttons.forEach((b, i) => {
        const matched = state.matched.includes(i);
        const shown = matched || state.open.includes(i);
        const symbol = puzzle.cards[i] as string;
        b.textContent = shown ? symbol : '';
        b.classList.toggle('is-open', shown);
        b.classList.toggle('is-matched', matched);
        b.setAttribute(
          'aria-label',
          `carte ${i + 1}, ${shown ? symbol : 'cachée'}${matched ? ', trouvée' : ''}`,
        );
      });
    };

    function onKey(e: KeyboardEvent, i: number): void {
      const row = Math.floor(i / GRID);
      const col = i % GRID;
      let target = -1;
      if (e.key === 'ArrowRight') target = row * GRID + Math.min(GRID - 1, col + 1);
      else if (e.key === 'ArrowLeft') target = row * GRID + Math.max(0, col - 1);
      else if (e.key === 'ArrowDown') target = Math.min(GRID - 1, row + 1) * GRID + col;
      else if (e.key === 'ArrowUp') target = Math.max(0, row - 1) * GRID + col;
      else if (e.key === 'Home') target = row * GRID;
      else if (e.key === 'End') target = row * GRID + GRID - 1;
      if (target < 0) return;
      e.preventDefault();
      buttons.forEach((b, k) => (b.tabIndex = k === target ? 0 : -1));
      buttons[target]?.focus();
    }

    function hideMismatch(): void {
      if (timeout !== undefined) window.clearTimeout(timeout);
      timeout = undefined;
      state = resolveMismatch(state);
      paint();
    }

    function onFlip(i: number): void {
      // Pendant l'affichage d'un échec, un clic recache la paire sans retourner de 3e carte.
      if (state.status === 'mismatch') {
        hideMismatch();
        return;
      }
      const res = flip(state, i);
      if (res.event === 'ignored') return;
      state = res.state;
      paint();
      if (res.event === 'first') return;
      callbacks.onMove();
      callbacks.onState?.({ matched: [...state.matched], moves: state.moves } satisfies FocusSave);
      if (res.event === 'match') {
        const pairs = state.matched.length / 2;
        live.textContent = `Paire trouvée : ${puzzle.cards[i]}. ${pairs} sur ${puzzle.cards.length / 2}.`;
        if (state.status === 'won') {
          live.textContent += ' Bravo, toutes les paires sont trouvées !';
          callbacks.onSolved();
        }
      } else {
        live.textContent = 'Pas de paire.';
        // Le délai est conservé même avec prefers-reduced-motion : seules les animations sont retirées.
        timeout = window.setTimeout(hideMismatch, MISMATCH_DELAY_MS);
      }
    }

    paint();
    container.append(grid, live);
    return {
      destroy() {
        if (timeout !== undefined) window.clearTimeout(timeout);
        container.replaceChildren();
      },
    };
  },
};
