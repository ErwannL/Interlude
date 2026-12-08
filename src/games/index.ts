import type { AnyGame } from '../core/game';
import { cadenceGame } from './cadence';
import { demoGame } from './demo';
import { entracteGame } from './entracte';
import { focusGame } from './focus';
import { pausaGame } from './pausa';
import { relaisGame } from './relais';
import { sidequestGame } from './sidequest';

/** Registre des jeux. Chaque nouveau jeu s'ajoute ici. */
export const games: readonly AnyGame[] = [
  demoGame,
  entracteGame,
  pausaGame,
  sidequestGame,
  relaisGame,
  focusGame,
  cadenceGame,
];
