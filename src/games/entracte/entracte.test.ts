// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { entracteGame } from './index';
import { MIN_UNBALANCED, type Cell, type EntractePuzzle, findErrors, generate, isSolved, replayClicks, solve, solveOne } from './logic';

function day(i: number): string {
  return new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10);
}
const puzzleFor = (i: number) => generate(createRng(dailySeed('entracte', day(i))));
/** Clics qui mènent de la grille de départ à `sol` (vide -> ♩ -> ♪). */
const clicksFor = (p: EntractePuzzle, sol: Cell[]): number[] =>
  sol.flatMap((v, i) => (p.cells[i] !== -1 ? [] : v === 0 ? [i] : [i, i]));

describe('entracte', () => {
  it(`${UNIQUENESS_DAYS} graines : solution unique et conforme aux règles`, () => {
    let unbalanced = 0;
    for (const dayStr of uniquenessDays) {
      const p = generate(createRng(dailySeed('entracte', dayStr)));
      expect(solve(p, 2)).toBe(1);
      const sol = solveOne(p) as Cell[];
      expect(isSolved(p, sol)).toBe(true);
      p.cells.forEach((v, k) => {
        if (v !== -1) expect(sol[k]).toBe(v);
      });
      expect(p.cells.some((v) => v === -1)).toBe(true);
      // les comptes de la bordure sont ceux de la solution, et ne sont pas tous équilibrés
      const n = p.size;
      p.rowCounts.forEach((want, r) => expect(sol.slice(r * n, r * n + n).filter((v) => v === 0)).toHaveLength(want));
      p.colCounts.forEach((want, c) => expect(sol.filter((v, i) => i % n === c && v === 0)).toHaveLength(want));
      unbalanced += [...p.rowCounts, ...p.colCounts].filter((x) => x !== n / 2).length;
      expect([...p.rowCounts, ...p.colCounts].filter((x) => x !== n / 2).length).toBeGreaterThanOrEqual(MIN_UNBALANCED);
    }
    expect(unbalanced / uniquenessDays.length).toBeGreaterThanOrEqual(MIN_UNBALANCED);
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
    const empty: EntractePuzzle = { size: 4, cells: new Array<Cell>(16).fill(-1), rowCounts: [2, 2, 2, 2], colCounts: [2, 2, 2, 2] };
    expect(solve(empty, 2)).toBe(2);
    expect(solve(empty, 1)).toBe(1);
    // comptes impossibles : cinq ♩ au total dans des lignes qui en veulent 4 et des colonnes qui en veulent 2
    expect(solve({ ...empty, rowCounts: [4, 0, 0, 0] })).toBe(0);
    const bad: EntractePuzzle = { ...empty, cells: new Array<Cell>(16).fill(-1) };
    bad.cells[0] = 0;
    bad.cells[1] = 0;
    bad.cells[2] = 0;
    expect(solve(bad)).toBe(0);
  });

  it('validation : triplets, comptes de ♩ et de ♪ (non équilibrés)', () => {
    const n = 4;
    const c = (s: string): Cell[] => [...s].map((x) => (x === '.' ? -1 : (Number(x) as Cell)));
    const p = (rows: number[], cols: number[]): EntractePuzzle => ({ size: n, cells: c('................'), rowCounts: rows, colCounts: cols });
    // 0101 / 0110 / 1001 / 1010 : 2 ♩ partout
    const good = c('0101011010011010');
    expect(isSolved(p([2, 2, 2, 2], [2, 2, 2, 2]), good)).toBe(true);
    expect(findErrors(p([2, 2, 2, 2], [2, 2, 2, 2]), c('000.............')).size).toBeGreaterThan(0);
    // les lignes 1 et 3 identiques ne sont plus une erreur (règle retirée), mais un mauvais compte en est une
    expect(isSolved(p([2, 2, 2, 2], [2, 2, 2, 2]), c('0110100101101001'))).toBe(true);
    expect(isSolved(p([2, 3, 2, 2], [2, 2, 2, 2]), good)).toBe(false);
    // comptes déséquilibrés : 3 ♩ et 1 ♪ sur certaines lignes
    const lopsided = c('0010110100101101');
    expect(isSolved(p([2, 2, 2, 2], [2, 2, 2, 2]), lopsided)).toBe(false);
    const rows = [0, 1, 2, 3].map((r) => lopsided.slice(r * n, r * n + n).filter((v) => v === 0).length);
    const cols = [0, 1, 2, 3].map((k) => lopsided.filter((v, i) => i % n === k && v === 0).length);
    expect(isSolved(p(rows, cols), lopsided)).toBe(true);
    expect(rows).toEqual([3, 1, 3, 1]);
    // trop de ♩ pour la bordure : cases signalées
    expect(findErrors(p([0, 2, 2, 2], [2, 2, 2, 2]), c('0...............')).has(0)).toBe(true);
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
    // bordures : un chiffre par ligne et par colonne
    expect([...root.querySelectorAll('.entracte-clue')].map((e) => e.textContent)).toEqual(
      [...p.colCounts, ...p.rowCounts].map((c) => `${c}`),
    );
    expect(root.querySelectorAll('.entracte-clue .pc-quarter svg')).toHaveLength(12);
    expect(root.querySelectorAll('.entracte-clue')).toHaveLength(12);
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
    [0, 0, 1, 0, 0, 1].forEach((v, k) => (cells[k] = v as Cell)); // 4 ♩, 2 ♪, aucun triplet
    const p: EntractePuzzle = { size: 6, cells: new Array<Cell>(36).fill(-1), rowCounts: [3, 3, 3, 3, 3, 3], colCounts: [3, 3, 3, 3, 3, 3] };
    const errors = findErrors(p, cells);
    expect([...errors].sort()).toEqual([0, 1, 3, 4]);
    expect(isSolved(p, cells)).toBe(false);
  });

  it('valide size et longueur des cases', () => {
    const full: EntractePuzzle = { size: 4, cells: new Array<Cell>(16).fill(-1), rowCounts: [2, 2, 2, 2], colCounts: [2, 2, 2, 2] };
    expect(() => generate(createRng(1), 5)).toThrow(RangeError);
    expect(() => solve({ size: 6, cells: [], rowCounts: [], colCounts: [] })).toThrow(RangeError);
    expect(() => solve({ size: 3, cells: new Array<Cell>(9).fill(-1), rowCounts: [], colCounts: [] })).toThrow(RangeError);
    expect(() => solve({ ...full, rowCounts: [2] })).toThrow(RangeError);
    expect(() => findErrors(full, [])).toThrow(RangeError);
    expect(() => isSolved(full, [-1])).toThrow(RangeError);
    expect(solve(puzzleFor(0), 0)).toBe(0);
  });
});
