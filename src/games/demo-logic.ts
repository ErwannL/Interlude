/** Logique pure du jeu Demo (sans DOM), partagée avec le serveur. */

import type { Rng } from '../core/seed.js';

export interface DemoPuzzle {
  target: number;
}

export function generate(rng: Rng): DemoPuzzle {
  return { target: rng.int(1, 9) };
}
