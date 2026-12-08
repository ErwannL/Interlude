import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { type RespirePuzzle, generate, isSolved, isValidPath, neighbors, randomHamiltonianPath, solve } from './logic';

/** Énumération brute (sans élagage) pour recouper le solveur. */
function bruteForce(p: RespirePuzzle): number[][] {
  const n = p.size;
  const total = n * n;
  const k = Math.max(...p.numbers);
  const out: number[][] = [];
  const start = p.numbers.indexOf(1);
  const rec = (path: number[]): void => {
    if (path.length === total) {
      if (isSolved(p, path)) out.push(path.slice());
      return;
    }
    for (const w of neighbors(path[path.length - 1] as number, n)) {
      if (path.includes(w)) continue;
      path.push(w);
      if (isValidPath(p, path)) rec(path);
      path.pop();
    }
  };
  if (start >= 0 && k >= 1) rec([start]);
  return out;
}

const day = (i: number): string => new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10);
const puzzleFor = (i: number) => generate(createRng(dailySeed('respire', day(i))));

describe('respire logique', () => {
  it(`${UNIQUENESS_DAYS} graines quotidiennes : solution unique, confirmée par énumération sur 5x5`, () => {
    for (const [i, dayStr] of uniquenessDays.entries()) {
      const p = generate(createRng(dailySeed('respire', dayStr)));
      expect([5, 6]).toContain(p.size);
      expect(solve(p, 2)).toBe(1);
      if (p.size === 5 && i % 10 === 0) expect(bruteForce(p)).toHaveLength(1);
    }
  });

  it(`${UNIQUENESS_DAYS} graines createRng(i) : solution unique et numéros 1..k cohérents`, () => {
    for (let i = 0; i < UNIQUENESS_DAYS; i++) {
      const p = generate(createRng(i));
      expect(solve(p, 2)).toBe(1);
      const nums = p.numbers.filter((v) => v > 0).sort((a, b) => a - b);
      expect(nums).toEqual(nums.map((_, idx) => idx + 1));
      expect(nums.length).toBeGreaterThanOrEqual(2);
      expect(nums.length).toBeLessThan(p.size * p.size);
    }
  });

  it('est déterministe', () => {
    expect(puzzleFor(3)).toEqual(puzzleFor(3));
    expect(puzzleFor(3)).not.toEqual(puzzleFor(4));
  });

  it('génère en moins de 200 ms en moyenne', () => {
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) puzzleFor(i);
    expect((performance.now() - t0) / 20).toBeLessThan(200);
  });

  it('chemin hamiltonien aléatoire : toutes les cases, pas adjacents', () => {
    for (let i = 0; i < 20; i++) {
      const n = 3 + (i % 4);
      const path = randomHamiltonianPath(createRng(i), n);
      expect(new Set(path).size).toBe(n * n);
      for (let j = 1; j < path.length; j++) {
        expect(neighbors(path[j - 1] as number, n)).toContain(path[j]);
      }
    }
  });

  it('solve : limit <= 0 renvoie 0, limit borne le compte', () => {
    const p: RespirePuzzle = { size: 5, numbers: [1, ...new Array<number>(23).fill(0), 2] };
    expect(solve(p, 0)).toBe(0);
    expect(solve(p, -3)).toBe(0);
    expect(solve(p, 1)).toBe(1);
    expect(solve(p, 2)).toBe(2);
    expect(solve(p, 1000)).toBe(bruteForce(p).length);
    expect(bruteForce(p).length).toBeGreaterThan(2);
  });

  it('solve : recoupe l’énumération sur des puzzles aléatoires 4x4', () => {
    const rng = createRng(7);
    for (let t = 0; t < 30; t++) {
      const numbers = new Array<number>(16).fill(0);
      const cells = rng.shuffle(Array.from({ length: 16 }, (_, i) => i)).slice(0, rng.int(2, 5));
      cells.forEach((c, idx) => (numbers[c] = idx + 1));
      const p: RespirePuzzle = { size: 4, numbers };
      expect(solve(p, 1000)).toBe(bruteForce(p).length);
    }
  });

  it('solve : cas dégénérés', () => {
    expect(solve({ size: 3, numbers: new Array<number>(9).fill(0) })).toBe(0); // aucun numéro
    expect(solve({ size: 3, numbers: [1, 0, 0, 0, 0, 0, 0, 0, 3] })).toBe(0); // numéro manquant
    expect(solve({ size: 3, numbers: [1, 1, 0, 0, 0, 0, 0, 0, 2] })).toBe(0); // doublon
    expect(solve({ size: 3, numbers: [1, 0, 0, 0, 0, 0, 0, 0, 0] })).toBe(0); // un seul numéro
    expect(solve({ size: 3, numbers: [1, 2, 0, 0, 0, 0, 0, 0, 0] })).toBe(0); // parité impossible
    expect(solve({ size: 3, numbers: [1, 2, 3, 6, 5, 4, 7, 8, 9] })).toBe(1); // tout numéroté
    expect(() => solve({ size: 3, numbers: [1, 2] })).toThrow(RangeError);
    expect(() => solve({ size: 2, numbers: [1, 0, 0, 2] })).toThrow(RangeError);
  });

  it('isValidPath / isSolved', () => {
    const p: RespirePuzzle = { size: 3, numbers: [1, 2, 3, 6, 5, 4, 7, 8, 9] };
    const full = [0, 1, 2, 5, 4, 3, 6, 7, 8];
    expect(isSolved(p, full)).toBe(true);
    expect(isSolved(p, full.slice(0, 8))).toBe(false);
    expect(isValidPath(p, [0, 1, 2])).toBe(true);
    expect(isValidPath(p, [1])).toBe(false); // ne démarre pas sur 1
    expect(isValidPath(p, [0, 2])).toBe(false); // non adjacentes
    expect(isValidPath(p, [0, 1, 0])).toBe(false); // case répétée
    expect(isValidPath(p, [0, 3])).toBe(false); // numéro hors ordre
    expect(isValidPath(p, [0, 99])).toBe(false);
  });
});
