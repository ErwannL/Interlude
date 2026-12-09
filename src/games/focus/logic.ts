/** Logique pure du jeu Focus (mémoire) : aucune dépendance au DOM. */

import type { Rng } from '../../core/seed.js';

export interface FocusPuzzle {
  /** Symboles de chaque carte, dans l'ordre de la grille (4 × 4). */
  cards: string[];
}

export type FocusStatus = 'idle' | 'one' | 'mismatch' | 'won';

export interface FocusState {
  cards: readonly string[];
  /** Cartes appariées (définitivement visibles). */
  matched: readonly number[];
  /** Cartes retournées en cours d'essai (0, 1 ou 2). */
  open: readonly number[];
  /** Nombre de coups = paires retournées. */
  moves: number;
  status: FocusStatus;
}

export type FlipEvent = 'ignored' | 'first' | 'match' | 'mismatch';

export const SYMBOLS = ['☕', '📎', '🗂️', '⏱️', '🎧', '🌿', '📌', '💡', '📅', '🪴', '✏️', '🧘'] as const;
export const PAIRS = 8;
export const GRID = 4;

export function initialState(puzzle: FocusPuzzle, matched: readonly number[] = [], moves = 0): FocusState {
  const valid = matched.filter((i) => Number.isInteger(i) && i >= 0 && i < puzzle.cards.length);
  return {
    cards: puzzle.cards,
    matched: valid,
    open: [],
    moves,
    status: valid.length === puzzle.cards.length ? 'won' : 'idle',
  };
}

/** Retourne la carte `index`. Renvoie le nouvel état et l'événement produit. */
export function flip(state: FocusState, index: number): { state: FocusState; event: FlipEvent } {
  const blocked =
    state.status === 'mismatch' ||
    state.status === 'won' ||
    index < 0 ||
    index >= state.cards.length ||
    state.matched.includes(index) ||
    state.open.includes(index);
  if (blocked) return { state, event: 'ignored' };

  if (state.open.length === 0) {
    return { state: { ...state, open: [index], status: 'one' }, event: 'first' };
  }

  const first = state.open[0] as number;
  const moves = state.moves + 1;
  if (state.cards[first] === state.cards[index]) {
    const matched = [...state.matched, first, index];
    const won = matched.length === state.cards.length;
    return {
      state: { ...state, matched, open: [], moves, status: won ? 'won' : 'idle' },
      event: 'match',
    };
  }
  return {
    state: { ...state, open: [first, index], moves, status: 'mismatch' },
    event: 'mismatch',
  };
}

/** Retourne face cachée les deux cartes d'un échec. */
export function resolveMismatch(state: FocusState): FocusState {
  if (state.status !== 'mismatch') return state;
  return { ...state, open: [], status: 'idle' };
}

/** Disposition valide : 16 cartes, 8 symboles distincts, chacun exactement 2 fois. */
export function isValidLayout(puzzle: FocusPuzzle): boolean {
  const cards = puzzle?.cards;
  if (!Array.isArray(cards) || cards.length !== PAIRS * 2) return false;
  const counts = new Map<string, number>();
  for (const c of cards) counts.set(c, (counts.get(c) ?? 0) + 1);
  return counts.size === PAIRS && [...counts.values()].every((n) => n === 2);
}

/** Huit symboles tirés au sort, chacun en double, puis mélangés. */
export function generate(rng: Rng): FocusPuzzle {
  const chosen = rng.shuffle(SYMBOLS).slice(0, PAIRS);
  return { cards: rng.shuffle([...chosen, ...chosen]) };
}

/** Borne du journal de retournements (≈ 300 essais) : sert aussi de limite de taille côté serveur. */
export const MAX_FLIPS = 600;

/**
 * Rejoue un journal de retournements (indices de cartes, dans l'ordre) depuis une partie neuve. Un échec en cours est
 * recaché avant le retournement suivant, comme dans le jeu. Renvoie null si un retournement est impossible
 * (carte hors grille, déjà trouvée ou déjà ouverte) ; les coups sont `state.moves`.
 */
export function replayFlips(puzzle: FocusPuzzle, flips: readonly number[]): FocusState | null {
  if (flips.length > MAX_FLIPS) return null;
  let state = initialState(puzzle);
  for (const index of flips) {
    state = resolveMismatch(state);
    const res = flip(state, index);
    if (res.event === 'ignored') return null;
    state = res.state;
  }
  return state;
}
