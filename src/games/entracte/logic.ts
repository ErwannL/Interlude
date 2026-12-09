import type { Rng } from '../../core/seed.js';

/** Valeur d'une case : -1 vide, 0 = ♩ (noire), 1 = ♪ (croche). */
export type Cell = -1 | 0 | 1;

/**
 * Puzzle Entracte : deux notes sur une grille, jamais trois identiques de suite. Chaque ligne et chaque colonne porte
 * en bordure le nombre exact de ♩ attendu ; ces comptes ne sont pas équilibrés (3 ♩ sur 6 n'est qu'un cas parmi
 * d'autres) et ce sont eux qui, avec les cases données, déterminent la solution.
 */
export interface EntractePuzzle {
  /** Côté de la grille (pair, >= 4). */
  size: number;
  /** Indices donnés, ligne par ligne (-1 = case à remplir). */
  cells: Cell[];
  /** Nombre de ♩ attendu dans chaque ligne. */
  rowCounts: number[];
  /** Nombre de ♩ attendu dans chaque colonne. */
  colCounts: number[];
}

export const DEFAULT_SIZE = 6;
/** Nombre minimal de lignes ou colonnes déséquilibrées (comptes de ♩ différents de size/2) dans un puzzle généré. */
export const MIN_UNBALANCED = 4;

function assertSize(n: number): void {
  if (!Number.isInteger(n) || n < 4 || n % 2 !== 0) throw new RangeError('size doit être un entier pair >= 4');
}

function assertPuzzle(p: EntractePuzzle): void {
  assertSize(p.size);
  if (p.cells.length !== p.size * p.size) throw new RangeError(`cells doit contenir ${p.size * p.size} cases`);
  if (p.rowCounts.length !== p.size || p.colCounts.length !== p.size) {
    throw new RangeError(`rowCounts et colCounts doivent contenir ${p.size} comptes`);
  }
}

function assertCells(cells: readonly unknown[], n: number): void {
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

/** Comptes de ♩ attendus : lignes puis colonnes. */
function targetsOf(p: Pick<EntractePuzzle, 'rowCounts' | 'colCounts'>): number[] {
  return [...p.rowCounts, ...p.colCounts];
}

/** Cases en erreur de règle : trois identiques de suite, ou plus de ♩ (ou de ♪) que la bordure ne l'autorise. */
export function findErrors(puzzle: EntractePuzzle, cells: readonly Cell[]): Set<number> {
  assertPuzzle(puzzle);
  const n = puzzle.size;
  assertCells(cells, n);
  const bad = new Set<number>();
  const targets = targetsOf(puzzle);
  getLines(n).forEach((line, li) => {
    const vals = line.map((i) => cells[i] as Cell);
    for (let k = 0; k + 2 < n; k++) {
      const v = vals[k] as Cell;
      if (v !== -1 && v === vals[k + 1] && v === vals[k + 2]) {
        bad.add(line[k] as number);
        bad.add(line[k + 1] as number);
        bad.add(line[k + 2] as number);
      }
    }
    const want = targets[li] as number;
    for (const s of [0, 1] as const) {
      const allowed = s === 0 ? want : n - want;
      if (vals.filter((v) => v === s).length > allowed) {
        line.forEach((i, k) => {
          if (vals[k] === s) bad.add(i);
        });
      }
    }
  });
  return bad;
}

/** Grille complète, comptes respectés, jamais trois identiques de suite. */
export function isSolved(puzzle: EntractePuzzle, cells: readonly Cell[]): boolean {
  assertPuzzle(puzzle);
  assertCells(cells, puzzle.size);
  return cells.every((v) => v !== -1) && findErrors(puzzle, cells).size === 0;
}

/**
 * Propagation (triplets, comptes de ♩ par ligne et colonne) ; false = contradiction. Modifie `g`.
 * Sans `targets`, seule la règle des triplets s'applique (génération d'une grille libre).
 */
function propagate(g: Cell[], n: number, targets: readonly number[] | null): boolean {
  const all = getLines(n);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [li, line] of all.entries()) {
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
      if (!targets) continue;
      const want = targets[li] as number;
      for (const s of [0, 1] as const) {
        const allowed = s === 0 ? want : n - want;
        let count = 0;
        for (let k = 0; k < n; k++) if (at(k) === s) count++;
        if (count > allowed) return false;
        if (count === allowed) {
          for (let k = 0; k < n; k++) if (at(k) === -1) set(k, (1 - s) as Cell);
        }
      }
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
  targets: readonly number[] | null,
  onSolution: (g: Cell[]) => boolean,
  rng?: Rng,
): void {
  const rec = (g: Cell[]): boolean => {
    if (!propagate(g, n, targets)) return false;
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
  assertPuzzle(puzzle);
  if (limit <= 0) return 0;
  let count = 0;
  search(puzzle.cells, puzzle.size, targetsOf(puzzle), () => {
    count++;
    return count >= limit;
  });
  return count;
}

/** Première solution trouvée, ou null. */
export function solveOne(puzzle: EntractePuzzle): Cell[] | null {
  assertPuzzle(puzzle);
  let sol: Cell[] | null = null;
  search(puzzle.cells, puzzle.size, targetsOf(puzzle), (g) => {
    sol = g;
    return true;
  });
  return sol;
}

/** Comptes de ♩ (lignes, colonnes) d'une grille complète. */
function countsOf(cells: readonly Cell[], n: number): { rowCounts: number[]; colCounts: number[] } {
  const counts = getLines(n).map((line) => line.filter((i) => cells[i] === 0).length);
  return { rowCounts: counts.slice(0, n), colCounts: counts.slice(n) };
}

/**
 * Grille complète aléatoire (jamais trois identiques de suite, comptes libres), dont les comptes servent de bordure ;
 * on retire ensuite des cases tant que l'unicité tient. Les grilles trop équilibrées sont écartées : le compte de ♩
 * doit être une vraie information.
 */
export function generate(rng: Rng, size = DEFAULT_SIZE): EntractePuzzle {
  assertSize(size);
  const empty: Cell[] = new Array<Cell>(size * size).fill(-1);
  let best: { full: Cell[]; spread: number } | null = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    let full: Cell[] | null = null;
    search(
      empty,
      size,
      null,
      (g) => {
        full = g;
        return true;
      },
      rng,
    );
    if (!full) throw new Error('aucune grille complète trouvée');
    const { rowCounts, colCounts } = countsOf(full, size);
    const spread = [...rowCounts, ...colCounts].filter((c) => c !== size / 2).length;
    if (!best || spread > best.spread) best = { full, spread };
    if (spread >= MIN_UNBALANCED) break;
  }
  const full = (best as { full: Cell[] }).full;
  const { rowCounts, colCounts } = countsOf(full, size);
  const cells: Cell[] = full.slice();
  const puzzle: EntractePuzzle = { size, cells, rowCounts, colCounts };
  for (const i of rng.shuffle(Array.from({ length: cells.length }, (_, k) => k))) {
    const keep = cells[i] as Cell;
    cells[i] = -1;
    if (solve(puzzle, 2) !== 1) cells[i] = keep;
  }
  return puzzle;
}

/** Borne du journal de clics : sert aussi de limite de taille côté serveur. */
export const MAX_CLICKS = 1500;

/**
 * Rejoue un journal de clics (indices de cases) : chaque clic sur une case libre la fait passer de vide à ♩, puis
 * à ♪, puis à vide. Renvoie la grille finale, ou null si un clic vise une case donnée, sort de la grille ou est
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
    solved = isSolved(puzzle, cells);
  }
  return cells;
}
