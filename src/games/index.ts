import type { AnyGame } from '../core/game';
import { demoGame } from './demo';
import { entracteGame } from './entracte';
import { sidequestGame } from './sidequest';

/** Registre des jeux. Chaque nouveau jeu s'ajoute ici. */
export const games: readonly AnyGame[] = [demoGame, entracteGame, sidequestGame];
