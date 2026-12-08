import type { Progress } from './storage';

export interface ProgressSession {
  /** Mémorise le dernier état de reprise émis par le jeu. */
  setState(state: unknown): void;
  /** Progression à sauvegarder : conserve toujours le dernier état connu tant que non résolu. */
  snapshot(timeMs: number, moves: number, solved?: boolean, failed?: boolean): Progress;
}

export function createProgressSession(initial?: Progress | null): ProgressSession {
  let lastState: unknown = initial?.state;
  return {
    setState(state) {
      lastState = state;
    },
    snapshot(timeMs, moves, solved = false, failed = false) {
      const base: Progress = failed ? { solved, timeMs, moves, failed } : { solved, timeMs, moves };
      return !solved && lastState !== undefined ? { ...base, state: lastState } : base;
    },
  };
}
