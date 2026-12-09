import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { cadenceGame } from './index';
import {
  MAX_BEATS,
  MIN_BEATS,
  MIN_INTERVAL,
  TOLERANCE,
  accuracy,
  beatTimes,
  generate,
  judge,
  markerPosition,
  passed,
  solve,
} from './logic';

describe('génération Cadence', () => {
  it(`${UNIQUENESS_DAYS} graines quotidiennes : calendrier valide, solution unique`, () => {
    for (const day of uniquenessDays) {
      const p = generate(createRng(dailySeed('cadence', day)));
      expect(solve(p, 2)).toBe(1);
      expect(p.intervals.length + 1).toBeGreaterThanOrEqual(MIN_BEATS);
      expect(p.intervals.length + 1).toBeLessThanOrEqual(MAX_BEATS);
      expect(Math.min(...p.intervals)).toBeGreaterThanOrEqual(MIN_INTERVAL);
      expect(p.intervals.at(-1) as number).toBeLessThan(p.intervals[0] as number);
    }
  });

  it('déterministe, et variable selon la graine', () => {
    const a = generate(createRng(dailySeed('cadence', '2026-12-08')));
    const b = generate(createRng(dailySeed('cadence', '2026-12-08')));
    const c = generate(createRng(dailySeed('cadence', '2026-12-09')));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('solve : limit <= 0 → 0 ; calendrier invalide → 0', () => {
    const p = generate(createRng(1));
    expect(solve(p, 0)).toBe(0);
    expect(solve(p, -1)).toBe(0);
    expect(solve({ intervals: [900, 800] })).toBe(0);
    expect(solve({ intervals: p.intervals.map(() => 100) })).toBe(0);
    expect(solve({ intervals: p.intervals.map(() => 800) })).toBe(0);
    expect(solve({ intervals: [...p.intervals].reverse() })).toBe(0);
    expect(cadenceGame.solve?.(p)).toBe(1);
  });
});

describe('judge', () => {
  const times = [1000, 1800, 2500];
  it('réussite dans la fenêtre, écart signé', () => {
    expect(judge(1100, times, 140)).toEqual({ index: 0, delta: 100, hit: true });
    expect(judge(1760, times, 140)).toEqual({ index: 1, delta: -40, hit: true });
  });
  it('bornes incluses, hors fenêtre = raté', () => {
    expect(judge(1140, times, 140).hit).toBe(true);
    expect(judge(1141, times, 140).hit).toBe(false);
    expect(judge(1400, times, 140)).toEqual({ index: -1, delta: 0, hit: false });
  });
  it('une balise ne compte qu’une fois', () => {
    expect(judge(1000, times, 140, new Set([0])).hit).toBe(false);
  });
  it('choisit la balise la plus proche', () => {
    expect(judge(1090, [1000, 1100], 140).index).toBe(1);
  });
});

describe('score', () => {
  it('précision et seuil de 70 %', () => {
    expect(accuracy(14, 0, 20)).toBe(0.7);
    expect(passed(14, 0, 20)).toBe(true);
    expect(passed(13, 0, 20)).toBe(false);
    expect(passed(20, 7, 20)).toBe(false);
    expect(accuracy(0, 5, 20)).toBe(0);
    expect(accuracy(1, 0, 0)).toBe(0);
  });
  it('marqueur : 1 à chaque balise, croissant entre deux', () => {
    const t = beatTimes(generate(createRng(3)));
    expect(markerPosition(t[3] as number, t)).toBe(0);
    expect(markerPosition((t[4] as number) - 0.001, t)).toBeGreaterThan(0.99);
    expect(markerPosition(0, t)).toBeLessThan(0.01);
    expect(markerPosition(1e9, t)).toBe(1);
    expect(TOLERANCE * 2).toBeLessThanOrEqual(MIN_INTERVAL);
  });
});

describe('Cadence mode détendu', () => {
  it('calendrier ralenti et fenêtre élargie ; fenêtres jamais chevauchées', async () => {
    const { RELAXED_SLOWDOWN, RELAXED_TOLERANCE, TOLERANCE, beatTimes, timingFor, endGrace, LEAD_IN, MIN_INTERVAL } = await import('./logic');
    expect(timingFor('normal')).toEqual({ scale: 1, tolerance: TOLERANCE });
    expect(timingFor('relaxed')).toEqual({ scale: RELAXED_SLOWDOWN, tolerance: RELAXED_TOLERANCE });
    expect(RELAXED_TOLERANCE).toBeGreaterThan(TOLERANCE);
    expect(2 * RELAXED_TOLERANCE).toBeLessThanOrEqual(MIN_INTERVAL * RELAXED_SLOWDOWN);
    const p = generate(createRng(7));
    const normal = beatTimes(p);
    const slow = beatTimes(p, LEAD_IN, RELAXED_SLOWDOWN);
    expect(slow[0]).toBe(normal[0]! * 2);
    expect(slow.at(-1)).toBe(normal.at(-1)! * 2);
    expect(endGrace('relaxed')).toBe(RELAXED_TOLERANCE + 250);
  });

  it('evaluateTaps : le mode détendu pardonne 250 ms d’écart, pas le mode normal', async () => {
    const { evaluateTaps, beatTimes, LEAD_IN, RELAXED_SLOWDOWN } = await import('./logic');
    const p = generate(createRng(7));
    const loose = beatTimes(p, LEAD_IN, RELAXED_SLOWDOWN).map((t) => t + 250);
    expect(evaluateTaps(p, loose, 'relaxed').passed).toBe(true);
    expect(evaluateTaps(p, beatTimes(p).map((t) => t + 250)).passed).toBe(false);
    // Les taps du calendrier normal ne passent pas dans le calendrier ralenti.
    expect(evaluateTaps(p, beatTimes(p), 'relaxed').passed).toBe(false);
  });
});
