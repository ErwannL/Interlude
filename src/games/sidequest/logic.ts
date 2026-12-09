/** Logique pure de Sidequest (sans DOM). */

import type { Rng } from '../../core/seed.js';
import { SOLUTIONS } from './words.js';

export const WORD_LENGTH = 5;
/** Huit essais : les indices sont des températures alphabétiques, pas des lettres (voir `feedback`). */
export const MAX_TRIES = 8;

/** Les mots à deviner, rangés dans l'ordre alphabétique : la « règle » qui sert à mesurer l'écart entre deux mots. */
const RULER: readonly string[] = [...SOLUTIONS].sort();

/** Noms des températures, du plus chaud (0) au plus froid (4). */
export const BAND_NAMES = ['brûlant', 'chaud', 'tiède', 'froid', 'glacial'] as const;
export type Band = 0 | 1 | 2 | 3 | 4;
/** Nombre maximal de mots à deviner entre l'essai et le mot caché pour chaque température (sauf la dernière). */
export const BAND_LIMITS: readonly number[] = [2, 8, 25, 70];

/**
 * Indice d'un essai : le mot caché est-il avant ou après l'essai dans l'ordre alphabétique (`dir`), et à quelle
 * température (`band`), d'après le nombre de mots à deviner qui séparent les deux. `found` : c'est le mot caché.
 */
export interface Feedback {
  found: boolean;
  /** -1 : le mot caché vient avant l'essai ; +1 : après ; 0 : trouvé. */
  dir: -1 | 0 | 1;
  /** 0 brûlant … 4 glacial ; 0 aussi quand le mot est trouvé. */
  band: Band;
}

const RULER_SET: ReadonlySet<string> = new Set(RULER);

/** Nombre de mots à deviner strictement avant `x` (recherche dichotomique). */
function below(x: string): number {
  let lo = 0;
  let hi = RULER.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((RULER[mid] as string) < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Nombre de mots à deviner strictement entre `a` et `b` dans l'ordre alphabétique. */
export function wordsBetween(a: string, b: string): number {
  const lo = a < b ? a : b;
  const hi = a < b ? b : a;
  return Math.max(0, below(hi) - below(lo) - (RULER_SET.has(lo) ? 1 : 0));
}

/** Température et direction de `guess` par rapport à `target` (mots en majuscules, sans accents). */
export function feedback(guess: string, target: string): Feedback {
  if (guess === target) return { found: true, dir: 0, band: 0 };
  const between = wordsBetween(guess, target);
  const found = BAND_LIMITS.findIndex((limit) => between <= limit);
  return { found: false, dir: guess < target ? 1 : -1, band: (found < 0 ? 4 : found) as Band };
}

export interface SidequestPuzzle {
  target: string;
}

/** Mot caché du jour : un mot-solution tiré avec le PRNG fourni. */
export function generate(rng: Rng): SidequestPuzzle {
  return { target: rng.pick(SOLUTIONS) };
}

/**
 * Bornes alphabétiques déduites des essais : le plus grand essai situé avant le mot caché et le plus petit situé après
 * (null tant qu'aucun essai ne borne de ce côté).
 */
export function bounds(guesses: readonly string[], target: string): { after: string | null; before: string | null } {
  let after: string | null = null;
  let before: string | null = null;
  for (const g of guesses) {
    if (g < target && (after === null || g > after)) after = g;
    if (g > target && (before === null || g < before)) before = g;
  }
  return { after, before };
}
