/** Classement : résolus d'abord, puis temps, puis coups (aligné sur src/social/ranking.ts). */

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

export type Verdict = 'won' | 'lost' | 'draw';

/** Verdict d'une réponse face au score à battre (une partie résolue). */
export function judge(response: Rankable, target: { timeMs: number; moves: number }): Verdict {
  const c = compareResults(response, { solved: true, ...target });
  return c < 0 ? 'won' : c > 0 ? 'lost' : 'draw';
}

/** Séries de jours résolus (UTC). `days` : jours distincts YYYY-MM-DD triés. `today` : YYYY-MM-DD. */
export function computeStreaks(days: readonly string[], today: string): { current: number; best: number } {
  const dayNum = (d: string): number => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
  let best = 0;
  let run = 0;
  let prev = Number.NaN;
  let lastRun = 0;
  for (const d of days) {
    const n = dayNum(d);
    run = n === prev + 1 ? run + 1 : 1;
    prev = n;
    best = Math.max(best, run);
    lastRun = run;
  }
  const t = dayNum(today);
  // La série reste vivante si le dernier jour résolu est aujourd'hui ou hier.
  const current = days.length > 0 && (prev === t || prev === t - 1) ? lastRun : 0;
  return { current, best };
}
