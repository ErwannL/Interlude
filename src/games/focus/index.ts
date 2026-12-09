import type { GameDefinition } from '../../core/game';
import { t } from '../../i18n';
import './focus.css';
import { focusPieceId, piece, settle } from '../../ui/pieces';
import { GRID, flip, generate, initialState, isValidLayout, replayFlips, resolveMismatch } from './logic';
import type { FocusPuzzle, FocusState } from './logic';

export type { FocusPuzzle } from './logic';

const MISMATCH_DELAY_MS = 800;

interface FocusSave {
  matched: number[];
  moves: number;
  /** Journal des retournements (indices de cartes, dans l'ordre) : le serveur le rejoue pour compter les coups. */
  flips: number[];
}

/** Reprise : le journal est rejoué ; sans journal valide, la partie repart de zéro. */
function parseSave(puzzle: FocusPuzzle, raw: unknown): { state: FocusState; flips: number[] } | null {
  const flips = (raw as Partial<FocusSave> | null | undefined)?.flips;
  if (!Array.isArray(flips) || !flips.every((n) => Number.isInteger(n))) return null;
  const state = replayFlips(puzzle, flips as number[]);
  return state ? { state, flips: [...(flips as number[])] } : null;
}

export const focusGame: GameDefinition<FocusPuzzle, FocusState> = {
  id: 'focus',
  name: 'Focus',
  icon: '🎯',
  generate,
  solve: (puzzle) => (isValidLayout(puzzle) ? 1 : 0),
  mount(container, puzzle, callbacks, options) {
    const save = parseSave(puzzle, options?.resume);
    let state = save?.state ?? initialState(puzzle);
    const flips = save?.flips ?? [];
    let timeout: number | undefined;

    const grid = document.createElement('div');
    grid.className = 'focus-grid';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', t('focus.grid'));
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

    let painted = false;
    const paint = (): void => {
      buttons.forEach((b, i) => {
        const matched = state.matched.includes(i);
        const shown = matched || state.open.includes(i);
        const symbol = puzzle.cards[i] as string;
        if (b.dataset.shown !== String(shown)) {
          b.dataset.shown = String(shown);
          const id = focusPieceId(symbol);
          b.replaceChildren(...(shown ? [id === null ? document.createTextNode(symbol) : piece(id)] : []));
          if (shown && painted) settle(b);
        }
        b.classList.toggle('is-open', shown);
        b.classList.toggle('is-matched', matched);
        b.setAttribute(
          'aria-label',
          t('focus.card', { n: i + 1, what: shown ? symbol : t('focus.hidden'), found: matched ? t('focus.found') : '' }),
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
      flips.push(i);
      paint();
      if (res.event === 'first') return;
      callbacks.onMove();
      callbacks.onState?.({ matched: [...state.matched], moves: state.moves, flips: [...flips] } satisfies FocusSave);
      if (res.event === 'match') {
        const pairs = state.matched.length / 2;
        live.textContent = t('focus.pair', { symbol: puzzle.cards[i] as string, pairs, total: puzzle.cards.length / 2 });
        if (state.status === 'won') {
          live.textContent += t('focus.win');
          callbacks.onSolved();
        }
      } else {
        live.textContent = t('focus.noPair');
        // Le délai est conservé même avec prefers-reduced-motion : seules les animations sont retirées.
        timeout = window.setTimeout(hideMismatch, MISMATCH_DELAY_MS);
      }
    }

    paint();
    painted = true;
    container.append(grid, live);
    return {
      destroy() {
        if (timeout !== undefined) window.clearTimeout(timeout);
        container.replaceChildren();
      },
    };
  },
};
