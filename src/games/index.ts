import type { AnyGame } from '../core/game';
import { demoGame } from './demo';
import { entracteGame } from './entracte';

/** Registre des jeux. Chaque nouveau jeu s'ajoute ici. */
export const games: readonly AnyGame[] = [demoGame, entracteGame];
