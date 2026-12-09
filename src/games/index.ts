import type { AnyGame } from '../core/game';
import { cadenceGame } from './cadence';
import { entracteGame } from './entracte';
import { focusGame } from './focus';
import { pausaGame } from './pausa';
import { relaisGame } from './relais';
import { respireGame } from './respire';
import { sidequestGame } from './sidequest';
import { sprintGame } from './sprint';

/** Registre des jeux. Chaque nouveau jeu s'ajoute ici. */
export const games: readonly AnyGame[] = [
  entracteGame,
  pausaGame,
  sidequestGame,
  relaisGame,
  focusGame,
  respireGame,
  sprintGame,
  cadenceGame,
];
