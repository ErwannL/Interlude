// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { esquisseGame } from './index';
import {
  type EsquissePuzzle,
  type Mark,
  MAX_SIZE,
  MIN_SIZE,
  cluesFromImage,
  cluesOf,
  generate,
  isSolved,
  replayClicks,
  solve,
  solveLine,
  solveOne,
} from './logic';

const day = (i: number): string => new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10);
const puzzleFor = (i: number): EsquissePuzzle => generate(createRng(dailySeed('esquisse', day(i))));
const clicksFor = (image: readonly number[]): number[] => image.flatMap((v, i) => (v === 1 ? [i] : []));

/** Toutes les lignes de `n` cases dont les indices valent `clue` (référence par force brute). */
function bruteLines(clue: readonly number[], n: number): number[][] {
  const out: number[][] = [];
  for (let m = 0; m < 1 << n; m++) {
    const line = Array.from({ length: n }, (_, i) => (m >> i) & 1);
    if (cluesOf(line).join() === clue.join()) out.push(line);
  }
  return out;
}

describe('esquisse : solveur de ligne', () => {
  it('cluesOf calcule les blocs', () => {
    expect(cluesOf([0, 1, 1, 0, 1, 0, 0, 1, 1, 1])).toEqual([2, 1, 3]);
    expect(cluesOf([0, 0, 0])).toEqual([]);
    expect(cluesOf([1, 1])).toEqual([2]);
  });

  it('déduit les cases communes (ligne pleine, chevauchement, ligne vide)', () => {
    expect(solveLine([5], new Array<number>(5).fill(-1))).toEqual([1, 1, 1, 1, 1]);
    expect(solveLine([4], new Array<number>(6).fill(-1))).toEqual([-1, -1, 1, 1, -1, -1]);
    expect(solveLine([], new Array<number>(4).fill(-1))).toEqual([0, 0, 0, 0]);
    expect(solveLine([2, 1], [-1, -1, -1, -1, -1])).toEqual([-1, 1, -1, -1, -1]);
  });

  it('renvoie null en cas de contradiction', () => {
    expect(solveLine([3], [0, 0, -1, -1])).toBeNull();
    expect(solveLine([1], [1, -1, 1])).toBeNull();
    expect(solveLine([2], [1, 0, 1, 0])).toBeNull();
  });

  it('concorde avec la force brute sur des lignes partiellement connues', () => {
    const rng = createRng(42);
    for (let t = 0; t < 300; t++) {
      const n = rng.int(3, 8);
      const truth = Array.from({ length: n }, () => (rng.next() < 0.5 ? 1 : 0));
      const clue = cluesOf(truth);
      const known = truth.map((v) => (rng.next() < 0.4 ? v : -1));
      const all = bruteLines(clue, n).filter((l) => l.every((v, i) => known[i] === -1 || known[i] === v));
      const expected = known.map((_, i) => {
        const vals = new Set(all.map((l) => l[i]));
        return vals.size === 1 ? (all[0] as number[])[i] as number : -1;
      });
      expect(solveLine(clue, known)).toEqual(expected);
    }
  });
});

describe('esquisse : solveur de grille', () => {
  it('compte les solutions, bornées par la limite', () => {
    // Deux diagonales possibles : ambigu.
    const ambiguous: EsquissePuzzle = { size: 2, rows: [[1], [1]], cols: [[1], [1]] };
    expect(solve(ambiguous, 5)).toBe(2);
    expect(solve(ambiguous, 1)).toBe(1);
    expect(solve(ambiguous, 0)).toBe(0);
    const unique: EsquissePuzzle = { size: 2, rows: [[2], [1]], cols: [[2], [1]] };
    expect(solve(unique)).toBe(1);
    expect(solveOne(unique)).toEqual([1, 1, 1, 0]);
    // Incohérent : plus de cases par lignes que par colonnes.
    expect(solve({ size: 2, rows: [[2], [2]], cols: [[1], [1]] })).toBe(0);
    expect(solveOne({ size: 2, rows: [[2], [2]], cols: [[1], [1]] })).toBeNull();
  });

  it('valide les dimensions', () => {
    expect(() => solve({ size: 3, rows: [], cols: [] })).toThrow(RangeError);
    expect(() => cluesFromImage([1], 3)).toThrow(RangeError);
    expect(() => generate(createRng(1), 1)).toThrow(RangeError);
  });
});

describe('esquisse : générateur', () => {
  it(`${UNIQUENESS_DAYS} graines : solution unique, taille 8 à 10, densité raisonnable`, () => {
    const sizes = new Set<number>();
    for (const dayStr of uniquenessDays) {
      const p = generate(createRng(dailySeed('esquisse', dayStr)));
      sizes.add(p.size);
      expect(p.size).toBeGreaterThanOrEqual(MIN_SIZE);
      expect(p.size).toBeLessThanOrEqual(MAX_SIZE);
      expect(solve(p, 2)).toBe(1);
      const image = solveOne(p) as number[];
      expect(cluesFromImage(image, p.size)).toEqual({ rows: p.rows, cols: p.cols });
      const density = image.filter((v) => v === 1).length / image.length;
      expect(density).toBeGreaterThan(0.3);
      expect(density).toBeLessThan(0.85);
      expect(p.rows.every((r) => r.length > 0) && p.cols.every((c) => c.length > 0)).toBe(true);
    }
    if (UNIQUENESS_DAYS >= 30) expect(sizes.size).toBe(MAX_SIZE - MIN_SIZE + 1);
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
});

describe('esquisse : journal et jeu', () => {
  it('replayClicks : rejoue le journal, refuse hors grille, clic après résolution et journal trop long', () => {
    const p = puzzleFor(1);
    const image = solveOne(p) as number[];
    const clicks = clicksFor(image);
    const marks = replayClicks(p, clicks) as Mark[];
    expect(marks.map((m) => (m === 1 ? 1 : 0))).toEqual(image);
    expect(isSolved(p, marks)).toBe(true);
    expect(replayClicks(p, [-1])).toBeNull();
    expect(replayClicks(p, [p.size ** 2])).toBeNull();
    expect(replayClicks(p, [...clicks, 0])).toBeNull();
    expect(replayClicks(p, new Array<number>(1501).fill(0))).toBeNull();
    // Cycle complet : vide -> noire -> croix -> vide.
    expect(replayClicks(p, [0, 0, 0])?.[0]).toBe(0);
    expect(replayClicks(p, [0, 0])?.[0]).toBe(2);
  });

  it('les croix ne comptent pas comme cases noires', () => {
    const p = puzzleFor(2);
    const image = solveOne(p) as number[];
    const withCrosses = [...clicksFor(image)];
    const empty = image.findIndex((v) => v === 0);
    expect(replayClicks(p, [empty, empty, ...withCrosses])?.[empty]).toBe(2);
    expect(isSolved(p, replayClicks(p, [empty, empty, ...withCrosses]) as Mark[])).toBe(true);
    expect(() => isSolved(p, [])).toThrow(RangeError);
  });

  it('mount : clic cycle les cases, onSolved à la fin, journal émis', () => {
    const p = puzzleFor(0);
    const image = solveOne(p) as number[];
    const root = document.createElement('div');
    let moves = 0;
    let solved = 0;
    let state: { clicks: number[] } | null = null;
    esquisseGame.mount(root, p, {
      onMove: () => moves++,
      onSolved: () => solved++,
      onState: (s) => (state = s as { clicks: number[] }),
    });
    const btns = root.querySelectorAll<HTMLButtonElement>('.esquisse-cell');
    expect(btns).toHaveLength(p.size ** 2);
    const black = clicksFor(image);
    for (const i of black) {
      expect(solved).toBe(0);
      (btns[i] as HTMLButtonElement).click();
    }
    expect(solved).toBe(1);
    expect(moves).toBe(black.length);
    expect((state as unknown as { clicks: number[] }).clicks).toEqual(black);
    expect(root.querySelector('[role="status"]')?.textContent).toMatch(/Bravo/);
    // Verrouillé après la résolution.
    (btns[0] as HTMLButtonElement).click();
    expect(moves).toBe(black.length);
  });

  it('mount : structure ARIA grid > row > gridcell > button, indices en en-têtes', () => {
    const p = puzzleFor(0);
    const root = document.createElement('div');
    esquisseGame.mount(root, p, { onMove: () => {}, onSolved: () => {} });
    expect(root.querySelectorAll('[role="grid"] > [role="row"]')).toHaveLength(p.size + 1);
    expect(root.querySelectorAll('[role="row"] > [role="gridcell"] > button')).toHaveLength(p.size ** 2);
    expect(root.querySelectorAll('[role="columnheader"]')).toHaveLength(p.size + 1);
    expect(root.querySelectorAll('[role="rowheader"]')).toHaveLength(p.size);
    expect(root.querySelector('.esquisse-clue-row')?.textContent).toBe(p.rows[0]?.join(' '));
  });

  it('mount : une reprise rejoue le journal ; déjà résolu appelle onSolved ; sans journal repart de zéro', () => {
    const p = puzzleFor(1);
    const image = solveOne(p) as number[];
    let solved = 0;
    esquisseGame.mount(document.createElement('div'), p, { onMove: () => {}, onSolved: () => solved++ }, { resume: { clicks: clicksFor(image) } });
    expect(solved).toBe(1);
    const root = document.createElement('div');
    esquisseGame.mount(root, p, { onMove: () => {}, onSolved: () => solved++ }, { resume: { marks: [] } });
    expect(solved).toBe(1);
    expect(root.querySelectorAll('[data-mark="1"]')).toHaveLength(0);
  });
});
