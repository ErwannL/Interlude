import type { AnyGame } from '../core/game';
import { demoGame } from './demo';
import { focusGame } from './focus';

/** Registre des jeux. Chaque nouveau jeu s'ajoute ici. */
export const games: readonly AnyGame[] = [demoGame, focusGame];
