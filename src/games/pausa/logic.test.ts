import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { FALLBACKS, MIN_CLUES, SECTIONS, findConflicts, generate, isSolved, replayClicks, solve, solveOne, type PausaPuzzle } from './logic';

const make = (day: string): PausaPuzzle => generate(createRng(dailySeed('pausa', day)));

/** Énumère la solution unique par force brute (indépendant du solveur). */
function bruteSolution(p: PausaPuzzle): number[][] {
  const out: number[][] = [];
  const cols: number[] = [];
  const rec = (r: number): void => {
    if (r === p.size) {
      const pieces = cols.map((c, i) => i * p.size + c);
      if (isSolved(p, pieces)) out.push(pieces);
      return;
    }
    for (let c = 0; c < p.size; c++) {
      cols.push(c);
      const pieces = cols.map((cc, i) => i * p.size + cc);
      // Sans l'exigence de complétude, findConflicts ne signale que les excès : isSolved tranche à la fin.
      if (findConflicts(p, pieces).size === 0) rec(r + 1);
      cols.pop();
    }
  };
  rec(0);
  return out;
}

describe('pausa', () => {
  it(`${UNIQUENESS_DAYS} graines : exactement 1 solution, zones conformes`, () => {
    const times: number[] = [];
    for (const day of uniquenessDays) {
      const t = performance.now();
      const p = make(day);
      times.push(performance.now() - t);
      expect(p.size).toBe(7);
      expect(p.zones).toHaveLength(49);
      expect(new Set(p.zones).size).toBe(7);
      expect(p.clues).toHaveLength(49);
      const given = p.clues.filter((c) => c >= 0);
      expect(given.length).toBeGreaterThanOrEqual(MIN_CLUES);
      expect(given.every((c) => c <= 4)).toBe(true);
      expect(solve(p, 5)).toBe(1);
      const sols = bruteSolution(p);
      expect(sols).toHaveLength(1);
      expect(isSolved(p, sols[0] as number[])).toBe(true);
      // une pièce par zone
      expect(new Set((sols[0] as number[]).map((i) => p.zones[i])).size).toBe(7);
      // aucun pupitre sur un siège, et chaque repère compte ses voisins
      expect((sols[0] as number[]).every((i) => p.clues[i] === -1)).toBe(true);
      expect(solveOne(p)).toEqual(sols[0]);
    }
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    expect(avg).toBeLessThan(300);
  });

  it('déterministe', () => {
    expect(make('2026-12-08')).toEqual(make('2026-12-08'));
    expect(make('2026-12-08')).not.toEqual(make('2026-12-09'));
  });

  it('détecte les conflits (diagonale, ligne, colonne, zone)', () => {
    // mêmes zones que le puzzle du 08/12, mais sans repère : seules les règles de placement jouent
    const p: PausaPuzzle = { ...make('2026-12-08'), clues: new Array<number>(49).fill(-1) };
    expect([...findConflicts(p, [0, 8])].sort((a, b) => a - b)).toEqual([0, 8]); // diagonale
    expect([...findConflicts(p, [0, 3])].sort((a, b) => a - b)).toEqual([0, 3]); // même ligne
    expect([...findConflicts(p, [0, 21])].sort((a, b) => a - b)).toEqual([0, 21]); // même colonne
    // zone : première paire de même zone, lignes/colonnes distinctes et non voisines
    let pair: [number, number] | undefined;
    for (let i = 0; i < 49 && !pair; i++) {
      for (let j = i + 1; j < 49; j++) {
        const dr = Math.abs(Math.floor(i / 7) - Math.floor(j / 7));
        const dc = Math.abs((i % 7) - (j % 7));
        if (p.zones[i] === p.zones[j] && dr >= 2 && dc >= 2) {
          pair = [i, j];
          break;
        }
      }
    }
    expect(pair).toBeDefined();
    const [zi, zj] = pair as [number, number];
    expect([...findConflicts(p, [zi, zj])].sort((x, y) => x - y)).toEqual([zi, zj]);
    // un voisin non conflictuel n'est pas signalé
    expect([...findConflicts(p, [0, 3 * 7 + 5, 8])].includes(26)).toBe(false);
    expect(isSolved(p, [0])).toBe(false);
  });

  it('repères : trop de pupitres autour, pas assez une fois tout posé, pupitre sur un siège', () => {
    const clues = new Array<number>(49).fill(-1);
    clues[8] = 1; // ligne 1, colonne 1
    const p: PausaPuzzle = { size: 7, zones: Array.from({ length: 49 }, (_, i) => i % 7), clues };
    expect(findConflicts(p, [0]).size).toBe(0); // un voisin : le repère est satisfait
    expect([...findConflicts(p, [8])]).toEqual([8]); // pupitre sur le siège
    expect([...findConflicts(p, [0, 2 * 7 + 2])].sort((a, b) => a - b)).toEqual([0, 8, 16]); // deux voisins
    expect(findConflicts(p, [3, 12, 3 * 7 + 3, 4 * 7 + 5, 5 * 7 + 1, 6 * 7 + 6, 2 * 7 + 4]).has(8)).toBe(true); // 0 voisin : manque
  });

  it('solve et solveOne : repères exacts, bornes', () => {
    const open: PausaPuzzle = { size: 7, zones: Array.from({ length: 49 }, (_, i) => i % 7), clues: new Array<number>(49).fill(-1) };
    expect(solve(open, 0)).toBe(0);
    const sol = solveOne(make('2026-12-08')) as number[];
    expect(sol).toHaveLength(7);
    expect(isSolved(make('2026-12-08'), sol)).toBe(true);
    const impossible: PausaPuzzle = { ...open, clues: open.clues.map((_, i) => (i === 24 ? 9 : -1)) };
    expect(solve(impossible)).toBe(0);
    expect(solveOne(impossible)).toBeNull();
  });

  it('replayClicks : refuse un clic sur un siège', () => {
    const p = make('2026-12-08');
    const seat = p.clues.findIndex((c) => c >= 0);
    const free = p.clues.findIndex((c) => c < 0);
    expect(replayClicks(p, [seat])).toBeNull();
    expect(replayClicks(p, [free, free])?.[free]).toBe(2);
    expect(SECTIONS.length).toBeGreaterThanOrEqual(7);
  });

  it('solve respecte la limite', () => {
    const open: PausaPuzzle = { size: 7, zones: Array.from({ length: 49 }, (_, i) => i % 7), clues: new Array<number>(49).fill(-1) };
    expect(solve(open, 3)).toBe(3);
  });

  it('refuse les tailles hors 4..12', () => {
    expect(() => generate(createRng(1), 3)).toThrow(RangeError);
    expect(() => generate(createRng(1), 13)).toThrow(RangeError);
    expect(() => solve({ size: 40, zones: [], clues: [] })).toThrow(RangeError);
  });

  it('puzzles de secours : solution unique', () => {
    for (const f of FALLBACKS) {
      const p: PausaPuzzle = { size: 7, zones: Array.from(f.zones, Number), clues: Array.from(f.clues, (c) => (c === '.' ? -1 : Number(c))) };
      expect(p.clues.filter((c) => c >= 0).length).toBeGreaterThanOrEqual(MIN_CLUES);
      expect(new Set(p.zones).size).toBe(7);
      expect(solve(p, 5)).toBe(1);
    }
  });

  it('échec de génération : renvoie un secours déterministe', () => {
    const a = generate(createRng(5), 7, 0);
    const b = generate(createRng(5), 7, 0);
    expect(a).toEqual(b);
    expect(solve(a, 2)).toBe(1);
  });
});
