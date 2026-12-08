/** Classement déterministe : résolus d'abord, puis temps, puis coups, puis identité (stabilité). */

import type { Entry, Score } from './backend';

export interface Rankable {
  solved: boolean;
  timeMs: number;
  moves: number;
}

/** < 0 si `a` est mieux classé que `b`. */
export function compareResults(a: Rankable, b: Rankable): number {
  if (a.solved !== b.solved) return a.solved ? -1 : 1;
  if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
  return a.moves - b.moves;
}

export function rankEntries(entries: readonly Entry[]): Entry[] {
  return [...entries].sort(
    (a, b) =>
      compareResults(a, b) ||
      a.player.displayName.localeCompare(b.player.displayName, 'en') ||
      (a.player.id < b.player.id ? -1 : a.player.id > b.player.id ? 1 : 0),
  );
}

export type Verdict = 'won' | 'lost' | 'draw';

/** Verdict d'un destinataire face au score à battre (le score à battre est une partie résolue). */
export function judge(response: Rankable, target: Score): Verdict {
  const c = compareResults(response, { solved: true, ...target });
  return c < 0 ? 'won' : c > 0 ? 'lost' : 'draw';
}
