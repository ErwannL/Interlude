import type { AnyGame } from '../core/game';
import { demoGame } from './demo';
import { entracteGame } from './entracte';
import { focusGame } from './focus';
import { pausaGame } from './pausa';

/** Registre des jeux. Chaque nouveau jeu s'ajoute ici. */
export const games: readonly AnyGame[] = [demoGame, entracteGame, pausaGame, focusGame];
