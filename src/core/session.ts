import type { Progress } from './storage';

export interface ProgressSession {
  /** Mémorise le dernier état de reprise émis par le jeu. */
  setState(state: unknown): void;
  /** Progression à sauvegarder : conserve le dernier état connu tant que non résolu ; `solved` reste vrai une fois atteint. */
  snapshot(timeMs: number, moves: number, solved?: boolean): Progress;
}

export function createProgressSession(initial?: Progress | null): ProgressSession {
  let lastState: unknown = initial?.state;
  let wasSolved = initial?.solved === true;
  return {
    setState(state) {
      lastState = state;
    },
    snapshot(timeMs, moves, solvedNow = false) {
      // `solved` est collant : une fois résolu, une sauvegarde ultérieure ne le réécrit jamais à false.
      wasSolved = wasSolved || solvedNow;
      const solved = wasSolved;
      const base = { solved, timeMs, moves };
      return !solved && lastState !== undefined ? { ...base, state: lastState } : base;
    },
  };
}
