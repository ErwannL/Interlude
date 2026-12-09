/** Contrat commun que tous les jeux Interlude implémentent. */

import type { PlayMode } from './play-mode';
import type { Rng } from './seed';

export interface GameCallbacks {
  /** Appelé à chaque coup joué (compteur de coups). */
  onMove(): void;
  /** Pénalité de temps (ms) à ajouter au chrono, comptée dans le temps enregistré. */
  onPenalty?(ms: number): void;
  /** Appelé quand le puzzle est résolu. */
  onSolved(): void;
  /** Appelé quand la partie est perdue (essais épuisés) : terminée sans succès. */
  onFailed?(): void;
  /** Sauvegarde optionnelle d'un état de reprise (sérialisable en JSON). */
  onState?(state: unknown): void;
}

export interface GameInstance {
  /** Nettoie le DOM et les écouteurs. */
  destroy(): void;
}

export interface MountOptions {
  /** État de reprise précédemment émis via onState. */
  resume?: unknown;
  /** Mode de jeu (défaut `normal`) : seuls Cadence et Sprint ont un mode détendu. */
  mode?: PlayMode;
}

export interface GameDefinition<Puzzle, State = unknown> {
  id: string;
  name: string;
  icon: string;
  /** Génère le puzzle du jour, uniquement à partir du PRNG fourni. */
  generate(rng: Rng): Puzzle;
  /** Nombre de solutions, borné par `limit` (défaut 2) : 1 = unique. */
  solve?(puzzle: Puzzle, limit?: number): number;
  mount(
    container: HTMLElement,
    puzzle: Puzzle,
    callbacks: GameCallbacks,
    options?: MountOptions,
  ): GameInstance;
  /** Type fantôme pour l'état interne du jeu. */
  readonly _state?: State;
}

/** Registre hétérogène : les jeux sont stockés sans leur type de puzzle. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- le registre mélange des types de puzzle différents
export type AnyGame = GameDefinition<any, any>;
