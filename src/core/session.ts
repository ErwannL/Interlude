import type { Progress } from './storage';

export interface ProgressSession {
  /** Mémorise le dernier état de reprise émis par le jeu. */
  setState(state: unknown): void;
  /**
   * Progression à sauvegarder : conserve le dernier état connu tant que la partie n'est pas terminée ;
   * `solved` et `failed` restent vrais une fois atteints.
   */
  snapshot(timeMs: number, moves: number, solved?: boolean, failed?: boolean): Progress;
}

export function createProgressSession(initial?: Progress | null): ProgressSession {
  let lastState: unknown = initial?.state;
  let wasSolved = initial?.solved === true;
  let wasFailed = initial?.failed === true;
  return {
    setState(state) {
      lastState = state;
    },
    snapshot(timeMs, moves, solvedNow = false, failedNow = false) {
      // `solved` et `failed` sont collants : une sauvegarde ultérieure ne les réécrit jamais à false.
      wasSolved = wasSolved || solvedNow;
      wasFailed = wasFailed || failedNow;
      const solved = wasSolved;
      const failedFinal = wasFailed && !solved; // solved l'emporte
      const base: Progress = failedFinal ? { solved, timeMs, moves, failed: true } : { solved, timeMs, moves };
      return !solved && !failedFinal && lastState !== undefined ? { ...base, state: lastState } : base;
    },
  };
}
