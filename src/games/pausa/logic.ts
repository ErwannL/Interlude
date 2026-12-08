import type { Rng } from '../../core/seed';

/** Puzzle Pausa : grille size×size, `zones[r*size+c]` = indice de zone (0..size-1). */
export interface PausaPuzzle {
  size: number;
  zones: number[];
}

export const DEFAULT_SIZE = 7;
/** Nombre maximal d'essais de génération avant de renoncer. */
export const MAX_ATTEMPTS = 2000;

/** Solution aléatoire : `cols[r]` = colonne de la pièce de la ligne r (colonnes distinctes, jamais voisines). */
function randomPlacement(size: number, rng: Rng): number[] | null {
  const cols: number[] = [];
  const used = new Array<boolean>(size).fill(false);
  const place = (r: number): boolean => {
    if (r === size) return true;
    for (const c of rng.shuffle(Array.from({ length: size }, (_, i) => i))) {
      if (used[c]) continue;
      if (r > 0 && Math.abs(c - (cols[r - 1] as number)) <= 1) continue;
      used[c] = true;
      cols.push(c);
      if (place(r + 1)) return true;
      cols.pop();
      used[c] = false;
    }
    return false;
  };
  return place(0) ? cols : null;
}

/** Fait croître une zone par pièce (flood-fill aléatoire multi-sources). */
function growZones(size: number, cols: number[], rng: Rng): number[] {
  const zones = new Array<number>(size * size).fill(-1);
  const frontier: number[] = [];
  cols.forEach((c, r) => {
    zones[r * size + c] = r;
    frontier.push(r * size + c);
  });
  while (frontier.length > 0) {
    const i = rng.int(0, frontier.length - 1);
    const cell = frontier[i] as number;
    const r = Math.floor(cell / size);
    const c = cell % size;
    const free: number[] = [];
    if (r > 0 && zones[cell - size] === -1) free.push(cell - size);
    if (r < size - 1 && zones[cell + size] === -1) free.push(cell + size);
    if (c > 0 && zones[cell - 1] === -1) free.push(cell - 1);
    if (c < size - 1 && zones[cell + 1] === -1) free.push(cell + 1);
    if (free.length === 0) {
      frontier[i] = frontier[frontier.length - 1] as number;
      frontier.pop();
      continue;
    }
    const next = rng.pick(free);
    zones[next] = zones[cell] as number;
    frontier.push(next);
  }
  return zones;
}

/**
 * Compte les solutions (backtracking ligne par ligne), arrêt dès `limit`.
 * Contraintes : une pièce par ligne/colonne/zone, jamais deux pièces voisines (diagonales comprises).
 */
export function solve(puzzle: PausaPuzzle, limit = 2): number {
  const { size, zones } = puzzle;
  let count = 0;
  let colMask = 0;
  let zoneMask = 0;
  const rec = (r: number, prevCol: number): void => {
    if (r === size) {
      count++;
      return;
    }
    for (let c = 0; c < size && count < limit; c++) {
      if (Math.abs(c - prevCol) <= 1) continue;
      const z = zones[r * size + c] as number;
      if ((colMask & (1 << c)) !== 0 || (zoneMask & (1 << z)) !== 0) continue;
      colMask |= 1 << c;
      zoneMask |= 1 << z;
      rec(r + 1, c);
      colMask &= ~(1 << c);
      zoneMask &= ~(1 << z);
    }
  };
  rec(0, -10);
  return count;
}

export function generate(rng: Rng, size = DEFAULT_SIZE): PausaPuzzle {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const cols = randomPlacement(size, rng);
    if (!cols) continue;
    const puzzle: PausaPuzzle = { size, zones: growZones(size, cols, rng) };
    if (solve(puzzle, 2) === 1) return puzzle;
  }
  throw new Error(`Pausa : aucun puzzle unique en ${MAX_ATTEMPTS} essais`);
}

/** `pieces` : indices de cases occupées. Retourne les cases en conflit. */
export function findConflicts(puzzle: PausaPuzzle, pieces: readonly number[]): Set<number> {
  const { size, zones } = puzzle;
  const bad = new Set<number>();
  for (let a = 0; a < pieces.length; a++) {
    for (let b = a + 1; b < pieces.length; b++) {
      const p = pieces[a] as number;
      const q = pieces[b] as number;
      const dr = Math.abs(Math.floor(p / size) - Math.floor(q / size));
      const dc = Math.abs((p % size) - (q % size));
      if (dr === 0 || dc === 0 || zones[p] === zones[q] || (dr <= 1 && dc <= 1)) {
        bad.add(p);
        bad.add(q);
      }
    }
  }
  return bad;
}

/** Résolu : `size` pièces sans conflit (solution unique, donc c'est la solution). */
export function isSolved(puzzle: PausaPuzzle, pieces: readonly number[]): boolean {
  return pieces.length === puzzle.size && findConflicts(puzzle, pieces).size === 0;
}
