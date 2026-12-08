// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { entracteGame } from './index';
import { type Cell, findErrors, generate, isSolved, solve, solveOne } from './logic';

function day(i: number): string {
  return new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10);
}
const puzzleFor = (i: number) => generate(createRng(dailySeed('entracte', day(i))));

describe('entracte', () => {
  it('100 graines : solution unique et conforme aux règles', () => {
    for (let i = 0; i < 100; i++) {
      const p = puzzleFor(i);
      expect(solve(p, 2)).toBe(1);
      const sol = solveOne(p) as Cell[];
      expect(isSolved(sol, p.size)).toBe(true);
      p.cells.forEach((v, k) => {
        if (v !== -1) expect(sol[k]).toBe(v);
      });
      expect(p.cells.some((v) => v === -1)).toBe(true);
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
    p.cells.forEach((v, i) => {
      if (v !== -1) return;
      const b = btns[i] as HTMLButtonElement;
      b.click();
      if (sol[i] === 1) b.click();
    });
    expect(solved).toBe(1);
    expect(moves).toBeGreaterThan(0);
  });
});
