/** Logique pure du jeu Cadence (réflexe et rythme) : aucune dépendance au DOM ni à l'horloge. */

import type { PlayMode } from '../../core/play-mode.js';
import type { Rng } from '../../core/seed.js';

export interface CadencePuzzle {
  /** Intervalles (ms) entre balises successives ; le 1er est l'écart entre la balise 0 et la balise 1. */
  intervals: number[];
}

/** Nombre de balises (bornes de validité). */
export const MIN_BEATS = 16;
export const MAX_BEATS = 24;
/** Plus petit intervalle jouable (ms) : deux fenêtres de tolérance ne doivent pas se chevaucher. */
export const MIN_INTERVAL = 300;
export const MAX_INTERVAL = 1200;
/** Demi-largeur de la fenêtre de réussite (ms) autour de chaque balise. */
export const TOLERANCE = 140;
/**
 * Mode détendu (WCAG 2.2.1) : rythme ralenti (calendrier multiplié par 2) et fenêtre élargie à 300 ms de chaque côté
 * (fenêtres de 600 ms pour un intervalle d'au moins 600 ms après ralentissement : deux fenêtres ne se chevauchent jamais).
 */
export const RELAXED_SLOWDOWN = 2;
export const RELAXED_TOLERANCE = 300;

export interface Timing {
  /** Facteur appliqué au délai initial et à chaque intervalle. */
  scale: number;
  tolerance: number;
}

export function timingFor(mode: PlayMode = 'normal'): Timing {
  return mode === 'relaxed' ? { scale: RELAXED_SLOWDOWN, tolerance: RELAXED_TOLERANCE } : { scale: 1, tolerance: TOLERANCE };
}
/** Part minimale de balises réussies pour gagner. */
export const PASS_RATIO = 0.7;
/** Délai (ms) avant la première balise, après le début de la partie. */
export const LEAD_IN = 1800;

const BEATS = 20;
const START_INTERVAL = 900;
const END_INTERVAL = 380;
/** Une balise peut être au plus 15 % plus lente que la précédente (accélération globalement monotone). */
const MAX_SLOWDOWN = 1.15;

export function generate(rng: Rng): CadencePuzzle {
  const count = BEATS - 1;
  const intervals: number[] = [];
  for (let i = 0; i < count; i++) {
    const base = START_INTERVAL + ((END_INTERVAL - START_INTERVAL) * i) / (count - 1);
    const jitter = 1 + (rng.next() * 2 - 1) * 0.06;
    let value = Math.round(base * jitter);
    const prev = intervals[i - 1];
    if (prev !== undefined) value = Math.min(value, Math.floor(prev * MAX_SLOWDOWN));
    intervals.push(Math.max(MIN_INTERVAL, value));
  }
  return { intervals };
}

/** Le calendrier est jouable : nombre de balises, intervalles bornés, accélération réelle. */
export function isValidSchedule(puzzle: CadencePuzzle): boolean {
  const { intervals } = puzzle;
  if (!Array.isArray(intervals)) return false;
  const beats = intervals.length + 1;
  if (beats < MIN_BEATS || beats > MAX_BEATS) return false;
  if (!intervals.every((v) => Number.isFinite(v) && v >= MIN_INTERVAL && v <= MAX_INTERVAL)) return false;
  for (let i = 1; i < intervals.length; i++) {
    if ((intervals[i] as number) > (intervals[i - 1] as number) * MAX_SLOWDOWN) return false;
  }
  return (intervals[intervals.length - 1] as number) < (intervals[0] as number) * 0.7;
}

export function solve(puzzle: CadencePuzzle, limit = 2): number {
  if (limit <= 0) return 0;
  return isValidSchedule(puzzle) ? 1 : 0;
}

/** Instants (ms, depuis le début de la partie) de chaque balise. */
export function beatTimes(puzzle: CadencePuzzle, leadIn: number = LEAD_IN, scale = 1): number[] {
  const times = [leadIn * scale];
  for (const gap of puzzle.intervals) times.push((times[times.length - 1] as number) + gap * scale);
  return times;
}

export interface Judgement {
  /** Indice de la balise visée, ou -1 si aucune dans la fenêtre. */
  index: number;
  /** Écart signé en ms (tap - balise) ; 0 si aucune balise. */
  delta: number;
  hit: boolean;
}

/**
 * Juge un tap : balise non consommée la plus proche, réussie si |écart| <= tolérance.
 * `used` contient les balises déjà réussies (une balise ne compte qu'une fois).
 */
export function judge(
  tapTime: number,
  times: readonly number[],
  tolerance: number = TOLERANCE,
  used: ReadonlySet<number> = new Set(),
): Judgement {
  let index = -1;
  let best = Infinity;
  times.forEach((t, i) => {
    if (used.has(i)) return;
    const d = Math.abs(tapTime - t);
    if (d <= tolerance && d < best) {
      best = d;
      index = i;
    }
  });
  if (index < 0) return { index: -1, delta: 0, hit: false };
  return { index, delta: tapTime - (times[index] as number), hit: true };
}

/** Précision = (réussites - taps parasites) / balises, bornée à [0, 1] : marteler ne paie pas. */
export function accuracy(hits: number, strays: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, (hits - strays) / total));
}

export function passed(hits: number, strays: number, total: number): boolean {
  return accuracy(hits, strays, total) >= PASS_RATIO;
}

/** Position du marqueur dans [0, 1] à l'instant `t` : 1 = dans la zone cible, à chaque balise. */
export function markerPosition(t: number, times: readonly number[]): number {
  const first = times[0] as number;
  for (let i = 0; i < times.length; i++) {
    const end = times[i] as number;
    if (t < end) {
      const start = i === 0 ? end - ((times[1] as number) - first) : (times[i - 1] as number);
      return Math.min(1, Math.max(0, (t - start) / (end - start)));
    }
  }
  return 1;
}

/** Délai (ms) après la dernière balise pendant lequel la partie reste ouverte aux taps. */
export const END_GRACE = TOLERANCE + 250;

/** Délai de grâce de fin de partie selon le mode. */
export function endGrace(mode: PlayMode = 'normal'): number {
  return timingFor(mode).tolerance + 250;
}

export interface TapEvaluation {
  hits: number;
  strays: number;
  total: number;
  passed: boolean;
}

/**
 * Rejoue un journal de taps (ms depuis le premier tap, ordre chronologique) avec le même juge que le jeu :
 * un tap avant la première balise n'est pas puni, un tap hors fenêtre ensuite compte comme parasite.
 */
export function evaluateTaps(puzzle: CadencePuzzle, taps: readonly number[], mode: PlayMode = 'normal'): TapEvaluation {
  const { scale, tolerance } = timingFor(mode);
  const times = beatTimes(puzzle, LEAD_IN, scale);
  const used = new Set<number>();
  let hits = 0;
  let strays = 0;
  for (const t of taps) {
    const j = judge(t, times, tolerance, used);
    if (j.hit) {
      used.add(j.index);
      hits++;
    } else if (t >= LEAD_IN * scale - tolerance) {
      strays++;
    }
  }
  const total = times.length;
  return { hits, strays, total, passed: passed(hits, strays, total) };
}
