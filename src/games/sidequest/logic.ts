/** Logique pure de Sidequest (sans DOM). */

import type { Rng } from '../../core/seed.js';
import { SOLUTIONS } from './words.js';

export type Clue = 'place' | 'ailleurs' | 'absente';

export const WORD_LENGTH = 5;
export const MAX_TRIES = 6;

/**
 * Indice de chaque lettre de `guess` par rapport à `target`.
 * Les doublons sont comptés : une lettre n'est « ailleurs » que s'il en reste
 * un exemplaire non apparié dans le mot caché.
 */
export function score(guess: string, target: string): Clue[] {
  const result: Clue[] = new Array<Clue>(guess.length).fill('absente');
  const remaining = new Map<string, number>();
  for (let i = 0; i < target.length; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'place';
    } else {
      const t = target[i] as string;
      remaining.set(t, (remaining.get(t) ?? 0) + 1);
    }
  }
  for (let i = 0; i < guess.length; i++) {
    if (result[i] === 'place') continue;
    const g = guess[i] as string;
    const left = remaining.get(g) ?? 0;
    if (left > 0) {
      result[i] = 'ailleurs';
      remaining.set(g, left - 1);
    }
  }
  return result;
}

export interface SidequestPuzzle {
  target: string;
}

/** Mot caché du jour : un mot-solution tiré avec le PRNG fourni. */
export function generate(rng: Rng): SidequestPuzzle {
  return { target: rng.pick(SOLUTIONS) };
}
