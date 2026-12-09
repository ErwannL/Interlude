import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import {
  MAX_ACTIONS,
  RESET,
  type PasserellesPuzzle,
  crossingsOf,
  cycleEdge,
  degrees,
  edgesOf,
  generate,
  isConnected,
  isSolved,
  replayActions,
  solve,
  solveOne,
} from './logic';

/** Énumération indépendante du solveur : parcours des liaisons avec contrôle des sommes, puis connexité. */
function bruteForce(p: PasserellesPuzzle): number {
  const edges = edgesOf(p);
  const cross = crossingsOf(p);
  const deg = p.islands.map(() => 0);
  const val = new Array<number>(edges.length).fill(0);
  let found = 0;
  const rec = (k: number): void => {
    if (k === edges.length) {
      if (p.islands.every((isl, i) => deg[i] === isl.count) && isConnected(p, val)) found++;
      return;
    }
    const e = edges[k]!;
    for (let w = 0; w <= 2; w++) {
      if (w > 0 && cross[k]!.some((o) => o < k && val[o]! > 0)) break;
      if (deg[e.a]! + w > p.islands[e.a]!.count || deg[e.b]! + w > p.islands[e.b]!.count) break;
      val[k] = w;
      deg[e.a] = deg[e.a]! + w;
      deg[e.b] = deg[e.b]! + w;
      rec(k + 1);
      deg[e.a] = deg[e.a]! - w;
      deg[e.b] = deg[e.b]! - w;
    }
    val[k] = 0;
  };
  rec(0);
  return found;
}

const puzzleOf = (day: string): PasserellesPuzzle => generate(createRng(dailySeed('passerelles', day)));

// Carré de quatre îlots à 2 ponts : un seul réseau possible (les quatre côtés simples).
const SMALL: PasserellesPuzzle = {
  size: 5,
  islands: [
    { cell: 0, count: 2 },
    { cell: 4, count: 2 },
    { cell: 20, count: 2 },
    { cell: 24, count: 2 },
  ],
};

describe('passerelles : structure', () => {
  it('liaisons entre voisins alignés, croisements repérés', () => {
    // 0 --- 2 sur la ligne 0 ; 1 en colonne 1 ; le pont horizontal 3-4 de la ligne 1 coupe la colonne.
    const p: PasserellesPuzzle = {
      size: 4,
      islands: [
        { cell: 1, count: 1 }, // 0 : ligne 0, col 1
        { cell: 4, count: 1 }, // 1 : ligne 1, col 0
        { cell: 7, count: 1 }, // 2 : ligne 1, col 3
        { cell: 13, count: 1 }, // 3 : ligne 3, col 1
      ],
    };
    const edges = edgesOf(p);
    expect(edges.map((e) => [e.a, e.b])).toEqual([
      [0, 3], // colonne 1 : 1 -> 13, traverse 5 (ligne 1) et 9
      [1, 2], // ligne 1 : 4 -> 7, traverse 5 et 6
    ]);
    expect(crossingsOf(p)).toEqual([[1], [0]]);
    expect(cycleEdge(p, [1, 0], 1).changed).toBe(false);
    expect(cycleEdge(p, [1, 0], 1).message).toMatch(/croiserait/);
    expect(cycleEdge(p, [0, 0], 1).bridges).toEqual([0, 1]);
  });

  it('cycle 0 -> 1 -> 2 -> 0', () => {
    let b: readonly number[] = edgesOf(SMALL).map(() => 0);
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      b = cycleEdge(SMALL, b, 0).bridges;
      seen.push(b[0] as number);
    }
    expect(seen).toEqual([1, 2, 0, 1]);
  });
});

describe('passerelles : solveur', () => {
  it('solution unique sur un petit plan, confirmée par énumération', () => {
    expect(solve(SMALL, 10)).toBe(1);
    expect(bruteForce(SMALL)).toBe(1);
    expect(solveOne(SMALL)).toEqual([1, 1, 1, 1]);
  });

  it('refuse un plan sans solution, ou non connexe', () => {
    expect(solve({ size: 5, islands: [{ cell: 0, count: 1 }] })).toBe(0);
    // Deux paires isolées : solution locale mais pas un seul réseau.
    const split: PasserellesPuzzle = {
      size: 5,
      islands: [
        { cell: 0, count: 1 },
        { cell: 2, count: 1 },
        { cell: 20, count: 1 },
        { cell: 22, count: 1 },
      ],
    };
    expect(solve(split, 10)).toBe(0);
    expect(solve({ size: 5, islands: [{ cell: 0, count: 9 }, { cell: 2, count: 9 }] })).toBe(0);
  });

  it('plusieurs solutions comptées, bornées par limit', () => {
    // Carré de 4 îlots à 3 ponts : côtés (1, 2, 1, 2) ou (2, 1, 2, 1).
    const sq: PasserellesPuzzle = {
      size: 3,
      islands: [
        { cell: 0, count: 3 },
        { cell: 2, count: 3 },
        { cell: 6, count: 3 },
        { cell: 8, count: 3 },
      ],
    };
    expect(solve(sq, 50)).toBe(2);
    expect(bruteForce(sq)).toBe(2);
    expect(solve(sq, 2)).toBe(2);
    expect(solve(sq, 0)).toBe(0);
  });

  it('solveur et énumération concordent sur des plans perturbés', () => {
    for (let s = 0; s < 40; s++) {
      const base = puzzleOf(`2027-02-${String((s % 28) + 1).padStart(2, '0')}`);
      const rng = createRng(s);
      const islands = base.islands.map((isl) => ({ ...isl }));
      for (let m = 0; m < 2; m++) {
        const isl = rng.pick(islands);
        isl.count = Math.max(1, Math.min(8, isl.count + rng.pick([-1, 1])));
      }
      const p = { ...base, islands };
      expect(solve(p, 3), `plan ${s}`).toBe(Math.min(3, bruteForce(p)));
    }
  });
});

describe('passerelles : générateur', () => {
  it('même graine, même plan ; tailles 7 à 9 ; 9 à 16 îlots de 1 à 8 ponts', () => {
    expect(puzzleOf('2027-03-01')).toEqual(puzzleOf('2027-03-01'));
    for (const day of uniquenessDays.slice(0, 40)) {
      const p = puzzleOf(day);
      expect(p.size).toBeGreaterThanOrEqual(7);
      expect(p.size).toBeLessThanOrEqual(9);
      expect(p.islands.length).toBeGreaterThanOrEqual(9);
      expect(p.islands.length).toBeLessThanOrEqual(16);
      const cells = p.islands.map((i) => i.cell);
      expect(cells).toEqual([...cells].sort((a, b) => a - b));
      expect(new Set(cells).size).toBe(cells.length);
      for (const i of p.islands) {
        expect(i.count).toBeGreaterThanOrEqual(1);
        expect(i.count).toBeLessThanOrEqual(8);
      }
    }
  });

  it(`${UNIQUENESS_DAYS} graines quotidiennes : solution unique, résolue par solveOne`, () => {
    for (const day of uniquenessDays) {
      const p = puzzleOf(day);
      expect(solve(p, 2), day).toBe(1);
      const sol = solveOne(p);
      expect(sol, day).not.toBeNull();
      expect(isSolved(p, sol as number[]), day).toBe(true);
    }
  });

  it('énumération indépendante : solution unique sur 30 graines', () => {
    for (const day of uniquenessDays.slice(0, 30)) expect(bruteForce(puzzleOf(day)), day).toBe(1);
  });

  it(`${UNIQUENESS_DAYS} graines createRng(i) : solution unique`, () => {
    for (let i = 0; i < UNIQUENESS_DAYS; i++) expect(solve(generate(createRng(i)), 2), String(i)).toBe(1);
  });
});

describe('passerelles : état et journal', () => {
  const p = puzzleOf('2027-01-05');
  const sol = solveOne(p) as number[];
  const actions = sol.flatMap((w, k) => Array.from({ length: w }, () => k));

  it('isSolved : la solution, pas un pont de moins ni de trop, pas de croisement', () => {
    expect(isSolved(p, sol)).toBe(true);
    const k = sol.findIndex((w) => w > 0);
    expect(isSolved(p, sol.map((w, i) => (i === k ? w - 1 : w)))).toBe(false);
    expect(isSolved(p, sol.slice(1))).toBe(false);
    expect(isSolved(p, sol.map((w, i) => (i === k ? 3 : w)))).toBe(false);
    expect(degrees(p, sol)).toEqual(p.islands.map((i) => i.count));
  });

  it('replayActions : journal valide, coups = actions, reset non compté', () => {
    const r = replayActions(p, actions);
    expect(r?.bridges).toEqual(sol);
    expect(r?.moves).toBe(actions.length);
    expect(replayActions(p, [actions[0] as number, RESET, ...actions])?.moves).toBe(actions.length + 1);
    // Cycle complet 0 -> 1 -> 2 -> 0 sur une liaison libre : 3 coups, état inchangé.
    expect(replayActions(p, [0, 0, 0])).toMatchObject({ moves: 3 });
  });

  it('replayActions refuse : action hors liaison, reset à vide, après la résolution, trop long', () => {
    expect(replayActions(p, [edgesOf(p).length])).toBeNull();
    expect(replayActions(p, [-2])).toBeNull();
    expect(replayActions(p, [1.5])).toBeNull();
    expect(replayActions(p, [RESET])).toBeNull();
    expect(replayActions(p, [...actions, 0])).toBeNull();
    expect(replayActions(p, Array.from({ length: MAX_ACTIONS + 1 }, () => 0))).toBeNull();
  });

  it('replayActions refuse un pont qui en croise un autre', () => {
    // Cherche une paire de liaisons qui se croisent dans un plan quelconque.
    for (let s = 0; s < 40; s++) {
      const q = puzzleOf(`2027-04-${String((s % 28) + 1).padStart(2, '0')}`);
      const cross = crossingsOf(q);
      const a = cross.findIndex((c) => c.length > 0);
      if (a < 0) continue;
      expect(replayActions(q, [a, cross[a]![0] as number])).toBeNull();
      return;
    }
    throw new Error('aucun croisement trouvé dans les plans testés');
  });
});
