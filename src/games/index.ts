import type { AnyGame } from '../core/game';
import { demoGame } from './demo';
import { pausaGame } from './pausa';

/** Registre des jeux. Chaque nouveau jeu s'ajoute ici. */
export const games: readonly AnyGame[] = [demoGame, pausaGame];
