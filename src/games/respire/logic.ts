import type { Rng } from '../../core/seed.js';

export interface RespirePuzzle {
  /** Côté de la grille (5 ou 6 par défaut). */
  size: number;
  /** Numéros donnés, ligne par ligne : 0 = case libre, sinon 1..k (tous présents une fois). */
  numbers: number[];
}

export const MIN_SIZE = 3;

function assertPuzzle(p: RespirePuzzle): number {
  const { size: n, numbers } = p;
  if (!Number.isInteger(n) || n < MIN_SIZE) throw new RangeError('size doit être un entier >= 3');
  if (numbers.length !== n * n) throw new RangeError(`numbers doit contenir ${n * n} cases`);
  return maxNumber(numbers);
}

/** Plus grand numéro de la grille (0 si aucun). */
export function maxNumber(numbers: readonly number[]): number {
  return numbers.reduce((m, v) => Math.max(m, v), 0);
}

/** Voisins orthogonaux d'une case. */
export function neighbors(i: number, n: number): number[] {
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  if (r > 0) out.push(i - n);
  if (c < n - 1) out.push(i + 1);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  return out;
}

export function areAdjacent(a: number, b: number, n: number): boolean {
  return neighbors(a, n).includes(b);
}

/** Le tracé est-il valide (cases distinctes, adjacentes, numéros croisés dans l'ordre) ? */
export function isValidPath(puzzle: RespirePuzzle, path: readonly number[]): boolean {
  const { size: n, numbers } = puzzle;
  const seen = new Set<number>();
  let next = 1;
  for (let k = 0; k < path.length; k++) {
    const i = path[k] as number;
    if (!Number.isInteger(i) || i < 0 || i >= n * n || seen.has(i)) return false;
    if (k > 0 && !areAdjacent(path[k - 1] as number, i, n)) return false;
    seen.add(i);
    const v = numbers[i] as number;
    if (k === 0 && v !== 1) return false;
    if (v !== 0) {
      if (v !== next) return false;
      next++;
    }
  }
  return true;
}

/** Tracé complet : toutes les cases couvertes, de 1 jusqu'au dernier numéro. */
export function isSolved(puzzle: RespirePuzzle, path: readonly number[]): boolean {
  const k = maxNumber(puzzle.numbers);
  if (k === 0 || path.length !== puzzle.size * puzzle.size) return false;
  if (!isValidPath(puzzle, path)) return false;
  return puzzle.numbers[path[path.length - 1] as number] === k;
}

/**
 * Nombre de solutions, borné par `limit` (défaut 2). Le chemin part de la case 1,
 * franchit les numéros dans l'ordre, couvre toute la grille et finit sur le dernier numéro.
 */
export function solve(puzzle: RespirePuzzle, limit = 2): number {
  const k = assertPuzzle(puzzle);
  if (limit <= 0) return 0;
  const { size: n, numbers } = puzzle;
  const total = n * n;
  const cellOf: number[] = new Array<number>(k + 1).fill(-1);
  for (let i = 0; i < total; i++) {
    const v = numbers[i] as number;
    if (v < 0 || !Number.isInteger(v)) return 0;
    if (v > 0) {
      if (cellOf[v] !== -1) return 0; // numéro en double
      cellOf[v] = i;
    }
  }
  if (k < 1) return 0;
  for (let v = 1; v <= k; v++) if (cellOf[v] === -1) return 0; // numéro manquant

  const nb: number[][] = Array.from({ length: total }, (_, i) => neighbors(i, n));
  const visited = new Array<boolean>(total).fill(false);
  const endCell = cellOf[k] as number;
  const startCell = cellOf[1] as number;
  if (startCell === endCell) return 0;
  let count = 0;

  /** Cases libres restantes : connexes depuis la tête et sans cul-de-sac autre que l'arrivée. */
  const feasible = (head: number, remaining: number): boolean => {
    if (remaining === 0) return true;
    const stack = [head];
    const reached = new Set<number>([head]);
    while (stack.length > 0) {
      const u = stack.pop() as number;
      for (const w of nb[u] as number[]) {
        if (!visited[w] && !reached.has(w)) {
          reached.add(w);
          stack.push(w);
        }
      }
    }
    if (reached.size - 1 !== remaining) return false;
    for (const u of reached) {
      if (u === head) continue;
      let deg = 0;
      for (const w of nb[u] as number[]) if (!visited[w] || w === head) deg++;
      if (u === endCell) {
        if (deg < 1) return false;
      } else if (deg < 2) {
        return false;
      }
    }
    return true;
  };

  /** `steps` = nombre de cases déjà visitées (tête incluse). */
  const rec = (head: number, steps: number, nextNum: number): boolean => {
    if (steps === total) {
      count++;
      return count >= limit;
    }
    for (const w of nb[head] as number[]) {
      if (visited[w]) continue;
      const v = numbers[w] as number;
      if (v !== 0 && v !== nextNum) continue;
      if (w === endCell && steps !== total - 1) continue;
      visited[w] = true;
      if (feasible(w, total - steps - 1) && rec(w, steps + 1, v !== 0 ? nextNum + 1 : nextNum)) return true;
      visited[w] = false;
    }
    return false;
  };

  visited[startCell] = true;
  if (feasible(startCell, total - 1)) rec(startCell, 1, 2);
  return count;
}

/** Chemin hamiltonien aléatoire : serpent initial, puis mouvements « backbite ». */
export function randomHamiltonianPath(rng: Rng, n: number): number[] {
  let path: number[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) path.push(r * n + (r % 2 === 0 ? c : n - 1 - c));
  }
  const m = path.length - 1;
  const pos = new Array<number>(n * n).fill(0);
  const iterations = n * n * 40;
  for (let it = 0; it < iterations; it++) {
    if (rng.next() < 0.5) path.reverse();
    // path[m] est l'extrémité qui bouge.
    path.forEach((cell, idx) => (pos[cell] = idx));
    const end = path[m] as number;
    const cand = neighbors(end, n).filter((w) => (pos[w] as number) < m - 1);
    if (cand.length === 0) continue;
    const j = pos[rng.pick(cand)] as number;
    // p0..pj, pm, pm-1, ..., pj+1
    path = [...path.slice(0, j + 1), ...path.slice(j + 1).reverse()];
  }
  return path;
}

function numbersFromWaypoints(total: number, path: readonly number[], waypoints: readonly number[]): number[] {
  const numbers = new Array<number>(total).fill(0);
  [...waypoints]
    .sort((a, b) => a - b)
    .forEach((pos, k) => {
      numbers[path[pos] as number] = k + 1;
    });
  return numbers;
}

/**
 * Chemin aléatoire, extrémités numérotées, puis ajout de repères jusqu'à l'unicité,
 * et retrait des repères devenus inutiles.
 */
export function generate(rng: Rng, size?: number): RespirePuzzle {
  const n = size ?? rng.int(5, 6);
  if (!Number.isInteger(n) || n < MIN_SIZE) throw new RangeError('size doit être un entier >= 3');
  const total = n * n;
  const path = randomHamiltonianPath(rng, n);
  const unique = (w: number[]): boolean =>
    solve({ size: n, numbers: numbersFromWaypoints(total, path, w) }, 2) === 1;

  let waypoints = [0, total - 1];
  const pool = rng.shuffle(Array.from({ length: total - 2 }, (_, k) => k + 1));
  while (!unique(waypoints)) {
    const next = pool.pop();
    if (next === undefined) break; // tout est numéroté : unique par construction
    waypoints.push(next);
  }
  for (const w of rng.shuffle(waypoints.filter((x) => x !== 0 && x !== total - 1))) {
    const without = waypoints.filter((x) => x !== w);
    if (unique(without)) waypoints = without;
  }
  return { size: n, numbers: numbersFromWaypoints(total, path, waypoints) };
}
