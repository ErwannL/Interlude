import type { AnyGame } from '../core/game';
import { cadenceGame } from './cadence';
import { demoGame } from './demo';
import { entracteGame } from './entracte';
import { esquisseGame } from './esquisse';
import { focusGame } from './focus';
import { passerellesGame } from './passerelles';
import { pausaGame } from './pausa';
import { relaisGame } from './relais';
import { respireGame } from './respire';
import { sidequestGame } from './sidequest';
import { sprintGame } from './sprint';

/** Registre des jeux. Chaque nouveau jeu s'ajoute ici. */
export const games: readonly AnyGame[] = [
  demoGame,
  entracteGame,
  pausaGame,
  sidequestGame,
  relaisGame,
  focusGame,
  respireGame,
  sprintGame,
  cadenceGame,
  passerellesGame,
  esquisseGame,
];
