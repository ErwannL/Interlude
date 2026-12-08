import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { findConflicts, generate, isSolved, solve, type PausaPuzzle } from './logic';

const days = Array.from({ length: 100 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 0, 1 + i));
  return d.toISOString().slice(0, 10);
});
const make = (day: string): PausaPuzzle => generate(createRng(dailySeed('pausa', day)));

/** Énumère la solution unique par force brute (indépendant du solveur). */
function bruteSolution(p: PausaPuzzle): number[][] {
  const out: number[][] = [];
  const cols: number[] = [];
  const rec = (r: number): void => {
    if (r === p.size) {
      out.push(cols.map((c, i) => i * p.size + c));
      return;
    }
    for (let c = 0; c < p.size; c++) {
      cols.push(c);
      const pieces = cols.map((cc, i) => i * p.size + cc);
      if (findConflicts(p, pieces).size === 0) rec(r + 1);
      cols.pop();
    }
  };
  rec(0);
  return out;
}

describe('pausa', () => {
  it('100 graines : exactement 1 solution, zones conformes', () => {
    const times: number[] = [];
    for (const day of days) {
      const t = performance.now();
      const p = make(day);
      times.push(performance.now() - t);
      expect(p.size).toBe(7);
      expect(p.zones).toHaveLength(49);
      expect(new Set(p.zones).size).toBe(7);
      expect(solve(p, 5)).toBe(1);
      const sols = bruteSolution(p);
      expect(sols).toHaveLength(1);
      expect(isSolved(p, sols[0] as number[])).toBe(true);
      // une pièce par zone
      expect(new Set((sols[0] as number[]).map((i) => p.zones[i])).size).toBe(7);
    }
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    expect(avg).toBeLessThan(300);
  });

  it('déterministe', () => {
    expect(make('2026-12-08')).toEqual(make('2026-12-08'));
    expect(make('2026-12-08')).not.toEqual(make('2026-12-09'));
  });

  it('détecte les conflits (diagonale, ligne, colonne, zone)', () => {
    const p = make('2026-12-08');
    expect(findConflicts(p, [0, 8]).size).toBe(2); // diagonale
    expect(findConflicts(p, [0, 3]).size).toBe(2); // même ligne
    expect(findConflicts(p, [0, 21]).size).toBe(2); // même colonne
    expect(isSolved(p, [0])).toBe(false);
  });

  it('solve respecte la limite', () => {
    const open: PausaPuzzle = { size: 7, zones: Array.from({ length: 49 }, (_, i) => i % 7) };
    expect(solve(open, 3)).toBe(3);
  });
});
