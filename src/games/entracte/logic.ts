import type { Rng } from '../../core/seed.js';

/** Valeur d'une case : -1 vide, 0 = ☀, 1 = ☾. */
export type Cell = -1 | 0 | 1;

export interface EntractePuzzle {
  /** Côté de la grille (pair). */
  size: number;
  /** Indices donnés, ligne par ligne (-1 = case à remplir). */
  cells: Cell[];
}

export const DEFAULT_SIZE = 6;

function assertSize(n: number): void {
  if (!Number.isInteger(n) || n < 4 || n % 2 !== 0) throw new RangeError('size doit être un entier pair >= 4');
}

function assertGrid(cells: readonly unknown[], n: number): void {
  assertSize(n);
  if (cells.length !== n * n) throw new RangeError(`cells doit contenir ${n * n} cases`);
}

/** Lignes puis colonnes, sous forme de listes d'indices. */
function buildLines(n: number): number[][] {
  const out: number[][] = [];
  for (let r = 0; r < n; r++) out.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) out.push(Array.from({ length: n }, (_, r) => r * n + c));
  return out;
}
const lineCache = new Map<number, number[][]>();
function getLines(n: number): number[][] {
  let l = lineCache.get(n);
  if (!l) {
    l = buildLines(n);
    lineCache.set(n, l);
  }
  return l;
}

/** Cases en erreur de règle (trois identiques, trop d'un symbole, lignes identiques). */
export function findErrors(cells: readonly Cell[], n: number): Set<number> {
  assertGrid(cells, n);
  const bad = new Set<number>();
  const all = getLines(n);
  for (const line of all) {
    const vals = line.map((i) => cells[i] as Cell);
    for (let k = 0; k + 2 < n; k++) {
      const v = vals[k] as Cell;
      if (v !== -1 && v === vals[k + 1] && v === vals[k + 2]) {
        bad.add(line[k] as number);
        bad.add(line[k + 1] as number);
        bad.add(line[k + 2] as number);
      }
    }
    for (const s of [0, 1]) {
      if (vals.filter((v) => v === s).length > n / 2) {
        line.forEach((i, k) => {
          if (vals[k] === s) bad.add(i);
        });
      }
    }
  }
  // Lignes (resp. colonnes) complètes identiques.
  for (const group of [all.slice(0, n), all.slice(n)]) {
    const full = group.filter((l) => l.every((i) => cells[i] !== -1));
    for (let a = 0; a < full.length; a++) {
      for (let b = a + 1; b < full.length; b++) {
        const la = full[a] as number[];
        const lb = full[b] as number[];
        if (la.every((i, k) => cells[i] === cells[lb[k] as number])) {
          la.forEach((i) => bad.add(i));
          lb.forEach((i) => bad.add(i));
        }
      }
    }
  }
  return bad;
}

/** Grille complète et conforme à toutes les règles. */
export function isSolved(cells: readonly Cell[], n: number): boolean {
  assertGrid(cells, n);
  return cells.every((v) => v !== -1) && findErrors(cells, n).size === 0;
}

/** Propagation (triplets, équilibre, lignes distinctes) ; false = contradiction. Modifie `g`. */
function propagate(g: Cell[], n: number): boolean {
  const all = getLines(n);
  let changed = true;
  while (changed) {
    changed = false;
    for (const line of all) {
      const at = (k: number): Cell => g[line[k] as number] as Cell;
      const set = (k: number, v: Cell): void => {
        g[line[k] as number] = v;
        changed = true;
      };
      for (let k = 0; k + 1 < n; k++) {
        const v = at(k);
        if (v === -1) continue;
        if (at(k + 1) === v) {
          if (k + 2 < n) {
            if (at(k + 2) === v) return false;
            if (at(k + 2) === -1) set(k + 2, (1 - v) as Cell);
          }
          if (k - 1 >= 0) {
            if (at(k - 1) === v) return false;
            if (at(k - 1) === -1) set(k - 1, (1 - v) as Cell);
          }
        }
        if (k + 2 < n && at(k + 2) === v && at(k + 1) === -1) set(k + 1, (1 - v) as Cell);
      }
      for (const s of [0, 1] as const) {
        let count = 0;
        for (let k = 0; k < n; k++) if (at(k) === s) count++;
        if (count > n / 2) return false;
        if (count === n / 2) {
          for (let k = 0; k < n; k++) if (at(k) === -1) set(k, (1 - s) as Cell);
        }
      }
    }
  }
  for (const group of [all.slice(0, n), all.slice(n)]) {
    const seen = new Set<string>();
    for (const line of group) {
      const vals = line.map((i) => g[i] as number);
      if (vals.includes(-1)) continue;
      const key = vals.join('');
      if (seen.has(key)) return false;
      seen.add(key);
    }
  }
  return true;
}

/**
 * Backtracking + propagation. `onSolution` est appelé pour chaque solution ;
 * la recherche s'arrête quand il renvoie true. Avec `rng`, l'ordre est aléatoire.
 */
function search(
  start: readonly Cell[],
  n: number,
  onSolution: (g: Cell[]) => boolean,
  rng?: Rng,
): void {
  const rec = (g: Cell[]): boolean => {
    if (!propagate(g, n)) return false;
    const free: number[] = [];
    for (let i = 0; i < g.length; i++) if (g[i] === -1) free.push(i);
    if (free.length === 0) return onSolution(g);
    const idx = rng ? rng.pick(free) : (free[0] as number);
    const order: Cell[] = rng && rng.next() < 0.5 ? [1, 0] : [0, 1];
    for (const v of order) {
      const next = g.slice();
      next[idx] = v;
      if (rec(next)) return true;
    }
    return false;
  };
  rec(start.slice());
}

/** Nombre de solutions du puzzle, borné par `limit` (défaut 2). */
export function solve(puzzle: EntractePuzzle, limit = 2): number {
  assertGrid(puzzle.cells, puzzle.size);
  if (limit <= 0) return 0;
  let count = 0;
  search(puzzle.cells, puzzle.size, () => {
    count++;
    return count >= limit;
  });
  return count;
}

/** Première solution trouvée, ou null. */
export function solveOne(puzzle: EntractePuzzle): Cell[] | null {
  assertGrid(puzzle.cells, puzzle.size);
  let sol: Cell[] | null = null;
  search(puzzle.cells, puzzle.size, (g) => {
    sol = g;
    return true;
  });
  return sol;
}

/** Solution complète aléatoire, puis retrait d'indices tant que l'unicité tient. */
export function generate(rng: Rng, size = DEFAULT_SIZE): EntractePuzzle {
  assertSize(size);
  const empty: Cell[] = new Array<Cell>(size * size).fill(-1);
  let full: Cell[] | null = null;
  search(
    empty,
    size,
    (g) => {
      full = g;
      return true;
    },
    rng,
  );
  if (!full) throw new Error('aucune grille complète trouvée');
  const cells: Cell[] = (full as Cell[]).slice();
  for (const i of rng.shuffle(Array.from({ length: cells.length }, (_, k) => k))) {
    const keep = cells[i] as Cell;
    cells[i] = -1;
    if (solve({ size, cells }, 2) !== 1) cells[i] = keep;
  }
  return { size, cells };
}

/** Borne du journal de clics : sert aussi de limite de taille côté serveur. */
export const MAX_CLICKS = 1500;

/**
 * Rejoue un journal de clics (indices de cases) : chaque clic sur une case libre la fait passer de vide à soleil, puis
 * à lune, puis à vide. Renvoie la grille finale, ou null si un clic vise une case donnée, sort de la grille ou est
 * joué après la résolution (le jeu se verrouille alors).
 */
export function replayClicks(puzzle: EntractePuzzle, clicks: readonly number[]): Cell[] | null {
  if (clicks.length > MAX_CLICKS) return null;
  const cells = puzzle.cells.slice();
  let solved = false;
  for (const i of clicks) {
    if (solved || !Number.isInteger(i) || i < 0 || i >= cells.length || puzzle.cells[i] !== -1) return null;
    const cur = cells[i] as Cell;
    cells[i] = (cur === -1 ? 0 : cur === 0 ? 1 : -1) as Cell;
    solved = isSolved(cells, puzzle.size);
  }
  return cells;
}
