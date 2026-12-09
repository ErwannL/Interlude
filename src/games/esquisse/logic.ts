import type { Rng } from '../../core/seed.js';

/** Case jouée : 0 vide, 1 noircie, 2 marquée d'une croix (« jamais noire », purement indicatif). */
export type Mark = 0 | 1 | 2;

export interface EsquissePuzzle {
  /** Côté de la grille (8 à 10). */
  size: number;
  /** Indices de chaque ligne (blocs de cases noires, de gauche à droite). Une ligne vide vaut `[]`. */
  rows: number[][];
  /** Indices de chaque colonne (de haut en bas). */
  cols: number[][];
}

export const MIN_SIZE = 8;
export const MAX_SIZE = 10;

/** Borne du journal de clics : sert aussi de limite de taille côté serveur. */
export const MAX_CLICKS = 1500;

/** Tentatives de génération avant d'abandonner (en pratique, quelques dizaines suffisent). */
const MAX_ATTEMPTS = 2000;

function assertSize(n: number): void {
  if (!Number.isInteger(n) || n < 2 || n > 20) throw new RangeError('size doit être un entier entre 2 et 20');
}

/** Indices d'une ligne de booléens (1 = noire). */
export function cluesOf(line: readonly number[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const v of line) {
    if (v === 1) run++;
    else if (run > 0) {
      out.push(run);
      run = 0;
    }
  }
  if (run > 0) out.push(run);
  return out;
}

/** Indices (lignes puis colonnes) d'une image `size × size` (1 = noire). */
export function cluesFromImage(image: readonly number[], size: number): { rows: number[][]; cols: number[][] } {
  assertSize(size);
  if (image.length !== size * size) throw new RangeError(`image doit contenir ${size * size} cases`);
  const rows: number[][] = [];
  const cols: number[][] = [];
  for (let k = 0; k < size; k++) {
    rows.push(cluesOf(image.slice(k * size, k * size + size)));
    cols.push(cluesOf(Array.from({ length: size }, (_, r) => image[r * size + k] as number)));
  }
  return { rows, cols };
}

function assertPuzzle(p: EsquissePuzzle): void {
  assertSize(p.size);
  if (p.rows.length !== p.size || p.cols.length !== p.size) throw new RangeError('rows et cols doivent avoir `size` lignes');
}

/**
 * Solveur de ligne : `line` contient -1 (inconnu), 0 (vide) ou 1 (noire). Renvoie la ligne déduite (cases communes à
 * tous les arrangements compatibles), ou null si aucun arrangement ne convient.
 */
export function solveLine(clue: readonly number[], line: readonly number[]): number[] | null {
  const n = line.length;
  const canBe1 = new Array<boolean>(n).fill(false);
  const canBe0 = new Array<boolean>(n).fill(false);
  const cur = new Array<number>(n).fill(0);
  // Longueur minimale du reste des blocs à partir du bloc b (blocs + séparateurs).
  const need = (b: number): number => {
    let s = 0;
    for (let k = b; k < clue.length; k++) s += (clue[k] as number) + (k > b ? 1 : 0);
    return s;
  };
  let found = false;
  const rec = (b: number, pos: number): void => {
    if (b === clue.length) {
      for (let i = pos; i < n; i++) if (line[i] === 1) return;
      for (let i = pos; i < n; i++) cur[i] = 0;
      found = true;
      for (let i = 0; i < n; i++) (cur[i] === 1 ? canBe1 : canBe0)[i] = true;
      return;
    }
    const len = clue[b] as number;
    const last = n - need(b);
    for (let start = pos; start <= last; start++) {
      // Cases vides entre le bloc précédent et celui-ci : aucune ne doit être connue noire.
      let ok = true;
      for (let i = pos; i < start && ok; i++) if (line[i] === 1) ok = false;
      for (let i = start; i < start + len && ok; i++) if (line[i] === 0) ok = false;
      const after = start + len;
      if (after < n && line[after] === 1) ok = false;
      if (!ok) continue;
      for (let i = pos; i < start; i++) cur[i] = 0;
      for (let i = start; i < after; i++) cur[i] = 1;
      if (after < n) cur[after] = 0;
      rec(b + 1, after < n ? after + 1 : after);
    }
  };
  rec(0, 0);
  if (!found) return null;
  return line.map((_, i) => (canBe1[i] && canBe0[i] ? -1 : canBe1[i] ? 1 : 0));
}

/** Propagation ligne par ligne jusqu'au point fixe ; false = contradiction. Modifie `g` (-1 / 0 / 1). */
function propagate(p: EsquissePuzzle, g: number[]): boolean {
  const n = p.size;
  let changed = true;
  while (changed) {
    changed = false;
    for (let k = 0; k < 2 * n; k++) {
      const isRow = k < n;
      const idx = isRow ? k : k - n;
      const cells = Array.from({ length: n }, (_, i) => (isRow ? idx * n + i : i * n + idx));
      const clue = (isRow ? p.rows[idx] : p.cols[idx]) as number[];
      const line = cells.map((c) => g[c] as number);
      const res = solveLine(clue, line);
      if (!res) return false;
      for (let i = 0; i < n; i++) {
        if (res[i] !== line[i]) {
          g[cells[i] as number] = res[i] as number;
          changed = true;
        }
      }
    }
  }
  return true;
}

/** Recherche (propagation + backtracking) ; `onSolution` renvoie true pour arrêter. */
function search(p: EsquissePuzzle, onSolution: (g: number[]) => boolean): void {
  const rec = (g: number[]): boolean => {
    if (!propagate(p, g)) return false;
    const i = g.indexOf(-1);
    if (i < 0) return onSolution(g);
    for (const v of [1, 0]) {
      const next = g.slice();
      next[i] = v;
      if (rec(next)) return true;
    }
    return false;
  };
  rec(new Array<number>(p.size * p.size).fill(-1));
}

/** Nombre d'images compatibles avec les indices, borné par `limit` (défaut 2). */
export function solve(puzzle: EsquissePuzzle, limit = 2): number {
  assertPuzzle(puzzle);
  if (limit <= 0) return 0;
  let count = 0;
  search(puzzle, () => ++count >= limit);
  return count;
}

/** Première image trouvée (1 = noire), ou null. */
export function solveOne(puzzle: EsquissePuzzle): number[] | null {
  assertPuzzle(puzzle);
  let sol: number[] | null = null;
  search(puzzle, (g) => {
    sol = g;
    return true;
  });
  return sol;
}

/** Image aléatoire de densité raisonnable : chaque ligne et chaque colonne a au moins une case noire. */
function randomImage(rng: Rng, size: number): number[] {
  const density = 0.55 + rng.next() * 0.15;
  return Array.from({ length: size * size }, () => (rng.next() < density ? 1 : 0));
}

/**
 * Image aléatoire, indices calculés, puis on ne garde que les images dont les indices ont une solution unique
 * (essais successifs avec des graines dérivées du PRNG fourni).
 */
export function generate(rng: Rng, size?: number): EsquissePuzzle {
  const n = size ?? rng.int(MIN_SIZE, MAX_SIZE);
  assertSize(n);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const image = randomImage(rng, n);
    const { rows, cols } = cluesFromImage(image, n);
    if (rows.some((r) => r.length === 0) || cols.some((c) => c.length === 0)) continue;
    const puzzle: EsquissePuzzle = { size: n, rows, cols };
    if (solve(puzzle, 2) === 1) return puzzle;
  }
  throw new Error('aucune image à solution unique trouvée');
}

/** Indices d'une grille jouée : seules les cases noircies comptent. */
function marksClues(marks: readonly Mark[], n: number): { rows: number[][]; cols: number[][] } {
  return cluesFromImage(marks.map((m) => (m === 1 ? 1 : 0)), n);
}

const sameClues = (a: readonly number[][], b: readonly number[][]): boolean =>
  a.every((c, i) => c.length === (b[i] as number[]).length && c.every((v, k) => v === (b[i] as number[])[k]));

/** Grille jouée conforme à tous les indices de lignes et de colonnes. */
export function isSolved(puzzle: EsquissePuzzle, marks: readonly Mark[]): boolean {
  assertPuzzle(puzzle);
  if (marks.length !== puzzle.size * puzzle.size) throw new RangeError(`marks doit contenir ${puzzle.size ** 2} cases`);
  const c = marksClues(marks, puzzle.size);
  return sameClues(c.rows, puzzle.rows) && sameClues(c.cols, puzzle.cols);
}

/** Lignes et colonnes dont les cases noircies correspondent exactement à l'indice (aide visuelle). */
export function satisfiedLines(puzzle: EsquissePuzzle, marks: readonly Mark[]): { rows: boolean[]; cols: boolean[] } {
  const c = marksClues(marks, puzzle.size);
  return {
    rows: puzzle.rows.map((r, i) => sameClues([r], [c.rows[i] as number[]])),
    cols: puzzle.cols.map((r, i) => sameClues([r], [c.cols[i] as number[]])),
  };
}

export function nextMark(m: Mark): Mark {
  return (m === 0 ? 1 : m === 1 ? 2 : 0) as Mark;
}

/**
 * Rejoue un journal de clics (indices de cases) : chaque clic fait passer la case de vide à noire, puis à croix, puis à
 * vide. Renvoie la grille finale, ou null si un clic sort de la grille ou est joué après la résolution (le jeu se
 * verrouille alors) ou si le journal dépasse `MAX_CLICKS`.
 */
export function replayClicks(puzzle: EsquissePuzzle, clicks: readonly number[]): Mark[] | null {
  assertPuzzle(puzzle);
  if (clicks.length > MAX_CLICKS) return null;
  const marks = new Array<Mark>(puzzle.size * puzzle.size).fill(0);
  let solved = false;
  for (const i of clicks) {
    if (solved || !Number.isInteger(i) || i < 0 || i >= marks.length) return null;
    marks[i] = nextMark(marks[i] as Mark);
    solved = isSolved(puzzle, marks);
  }
  return marks;
}
