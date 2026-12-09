// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { entracteGame } from './index';
import { type Cell, type EntractePuzzle, findErrors, generate, isSolved, replayClicks, solve, solveOne } from './logic';

function day(i: number): string {
  return new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10);
}
const puzzleFor = (i: number) => generate(createRng(dailySeed('entracte', day(i))));
/** Clics qui mènent de la grille de départ à `sol` (vide -> ☀ -> ☾). */
const clicksFor = (p: EntractePuzzle, sol: Cell[]): number[] =>
  sol.flatMap((v, i) => (p.cells[i] !== -1 ? [] : v === 0 ? [i] : [i, i]));

describe('entracte', () => {
  it(`${UNIQUENESS_DAYS} graines : solution unique et conforme aux règles`, () => {
    for (const dayStr of uniquenessDays) {
      const p = generate(createRng(dailySeed('entracte', dayStr)));
      expect(solve(p, 2)).toBe(1);
      const sol = solveOne(p) as Cell[];
      expect(isSolved(sol, p.size)).toBe(true);
      p.cells.forEach((v, k) => {
        if (v !== -1) expect(sol[k]).toBe(v);
      });
      expect(p.cells.some((v) => v === -1)).toBe(true);
    }
  });

  it('replayClicks : rejoue le journal, refuse case donnée, hors grille et clic après résolution', () => {
    const p = puzzleFor(1);
    const sol = solveOne(p) as Cell[];
    const clicks = clicksFor(p, sol);
    expect(replayClicks(p, clicks)).toEqual(sol);
    const given = p.cells.findIndex((v) => v !== -1);
    const free = p.cells.findIndex((v) => v === -1);
    expect(replayClicks(p, [given])).toBeNull();
    expect(replayClicks(p, [-1])).toBeNull();
    expect(replayClicks(p, [p.cells.length])).toBeNull();
    expect(replayClicks(p, [...clicks, free])).toBeNull();
    expect(replayClicks(p, new Array<number>(1501).fill(free))).toBeNull();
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

  it('solve borne le nombre de solutions et détecte l’impossible', () => {
    const empty = { size: 4, cells: new Array<Cell>(16).fill(-1) };
    expect(solve(empty, 2)).toBe(2);
    expect(solve(empty, 1)).toBe(1);
    const bad = { size: 4, cells: new Array<Cell>(16).fill(-1) };
    bad.cells[0] = 0;
    bad.cells[1] = 0;
    bad.cells[2] = 0;
    expect(solve(bad)).toBe(0);
  });

  it('validation : triplets, équilibre et doublons', () => {
    const n = 4;
    const c = (s: string): Cell[] => [...s].map((x) => (x === '.' ? -1 : (Number(x) as Cell)));
    expect(findErrors(c('000.............'), n).size).toBeGreaterThan(0);
    expect(findErrors(c('0101011010011010'), n).size).toBe(0);
    expect(isSolved(c('0101011010011010'), n)).toBe(true);
    // lignes 1 et 3 identiques
    expect(isSolved(c('0101011001010110'), n)).toBe(false);
  });

  it('mount : clic cycle les cases, onSolved à la fin', () => {
    const p = puzzleFor(0);
    const sol = solveOne(p) as Cell[];
    const root = document.createElement('div');
    let moves = 0;
    let solved = 0;
    entracteGame.mount(root, p, {
      onMove: () => moves++,
      onSolved: () => solved++,
    });
    const btns = root.querySelectorAll<HTMLButtonElement>('.entracte-cell');
    expect(btns).toHaveLength(36);
    const free = p.cells.map((v, i) => (v === -1 ? i : -1)).filter((i) => i >= 0);
    const last = free[free.length - 1] as number;
    for (const i of free) {
      const b = btns[i] as HTMLButtonElement;
      b.click();
      if (sol[i] === 1) b.click();
      if (i !== last) expect(solved).toBe(0);
    }
    expect(solved).toBe(1);
    expect(moves).toBeGreaterThan(0);
  });

  it('mount : structure ARIA grid > row > gridcell > button', () => {
    const root = document.createElement('div');
    entracteGame.mount(root, puzzleFor(0), { onMove: () => {}, onSolved: () => {} });
    expect(root.querySelectorAll('[role="grid"] > [role="row"]')).toHaveLength(6);
    expect(root.querySelectorAll('[role="row"] > [role="gridcell"] > button')).toHaveLength(36);
  });

  it('mount : un état repris déjà résolu appelle onSolved', () => {
    const p = puzzleFor(1);
    const sol = solveOne(p) as Cell[];
    let solved = 0;
    entracteGame.mount(
      document.createElement('div'),
      p,
      { onMove: () => {}, onSolved: () => solved++ },
      { resume: { cells: sol, clicks: clicksFor(p, sol) } },
    );
    expect(solved).toBe(1);
  });

  it('findErrors signale un déséquilibre sans triplet', () => {
    const cells: Cell[] = new Array<Cell>(36).fill(-1);
    [0, 0, 1, 0, 0, 1].forEach((v, k) => (cells[k] = v as Cell)); // 4 ☀, 2 ☾, aucun triplet
    const errors = findErrors(cells, 6);
    expect([...errors].sort()).toEqual([0, 1, 3, 4]);
    expect(isSolved(cells, 6)).toBe(false);
  });

  it('valide size et longueur des cases', () => {
    expect(() => generate(createRng(1), 5)).toThrow(RangeError);
    expect(() => solve({ size: 6, cells: [] })).toThrow(RangeError);
    expect(() => solve({ size: 3, cells: new Array<Cell>(9).fill(-1) })).toThrow(RangeError);
    expect(() => findErrors([], 6)).toThrow(RangeError);
    expect(() => isSolved([-1], 4)).toThrow(RangeError);
    expect(solve(puzzleFor(0), 0)).toBe(0);
  });
});
