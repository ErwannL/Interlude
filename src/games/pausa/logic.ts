import type { Rng } from '../../core/seed.js';

/**
 * Puzzle Pausa : l'orchestre s'installe sur une grille size×size. `zones[r*size+c]` = section de l'orchestre
 * (0..size-1). `clues[r*size+c]` : -1 = case libre ; sinon c'est une case-repère (un siège de musicien : aucun pupitre
 * n'y tient) qui indique combien de pupitres l'entourent (8 cases voisines).
 */
export interface PausaPuzzle {
  size: number;
  zones: number[];
  clues: number[];
}

/** Noms des sections de l'orchestre (une par zone). */
export const SECTIONS: readonly string[] = [
  'Cordes',
  'Bois',
  'Cuivres',
  'Percussions',
  'Harpes',
  'Chœur',
  'Claviers',
  'Solistes',
  'Cors',
  'Violoncelles',
  'Flûtes',
  'Timbales',
];

/** Nombre minimal de cases-repères d'un puzzle généré : le nombre de voisins est toujours une vraie contrainte. */
export const MIN_CLUES = 5;

export const DEFAULT_SIZE = 7;
export const MIN_SIZE = 4;
/** Les masques de colonnes et de zones sont des entiers 32 bits : 12 reste très en dessous. */
export const MAX_SIZE = 12;

/** Puzzles 7×7 de secours (zones, puis repères : `.` = case libre), pré-vérifiés à solution unique (testés unitairement). */
export const FALLBACKS: readonly { zones: string; clues: string }[] = [
  { zones: '1111100211111322223335222333524333355666665566666', clues: '...........1.1......01..........1................' },
  { zones: '0000111000111144021114452113445511144555556445555', clues: '0......0..........................1..1......0....' },
  { zones: '0001111001111100422220044433644455366645556666555', clues: '....1....1.........2.0.......................1...' },
];

function assertSize(size: number): void {
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) {
    throw new RangeError(`Pausa : taille ${size} invalide (${MIN_SIZE} à ${MAX_SIZE})`);
  }
}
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

/** Nombre de pupitres dans les 8 cases autour de la case `i` (`cols[r]` = colonne du pupitre de la ligne r, ou -1). */
function around(size: number, cols: readonly number[], i: number): number {
  const r = Math.floor(i / size);
  const c = i % size;
  let n = 0;
  for (let rr = Math.max(0, r - 1); rr <= Math.min(size - 1, r + 1); rr++) {
    const cc = cols[rr] as number;
    if (cc >= 0 && Math.abs(cc - c) <= 1) n++;
  }
  return n;
}

/**
 * Parcourt les solutions (backtracking ligne par ligne), arrêt dès que `onSolution` renvoie true.
 * Contraintes : un pupitre par ligne/colonne/section, jamais deux pupitres voisins (diagonales comprises), aucun pupitre
 * sur une case-repère, et chaque repère compte exactement les pupitres voisins.
 */
function search(puzzle: PausaPuzzle, onSolution: (cols: readonly number[]) => boolean): void {
  const { size, zones, clues } = puzzle;
  assertSize(size);
  const cols = new Array<number>(size).fill(-1);
  let colMask = 0;
  let zoneMask = 0;
  /** Les repères de la ligne r ne dépendent que des lignes r-1, r et r+1. */
  const rowOk = (r: number): boolean => {
    for (let c = 0; c < size; c++) {
      const want = clues[r * size + c] as number;
      if (want >= 0 && around(size, cols, r * size + c) !== want) return false;
    }
    return true;
  };
  const rec = (r: number): boolean => {
    if (r === size) return rowOk(size - 1) && onSolution(cols);
    const prevCol = r > 0 ? (cols[r - 1] as number) : -10;
    for (let c = 0; c < size; c++) {
      if (Math.abs(c - prevCol) <= 1) continue;
      if ((clues[r * size + c] as number) >= 0) continue;
      const z = zones[r * size + c] as number;
      if ((colMask & (1 << c)) !== 0 || (zoneMask & (1 << z)) !== 0) continue;
      colMask |= 1 << c;
      zoneMask |= 1 << z;
      cols[r] = c;
      const ok = (r === 0 || rowOk(r - 1)) && rec(r + 1);
      cols[r] = -1;
      colMask &= ~(1 << c);
      zoneMask &= ~(1 << z);
      if (ok) return true;
    }
    return false;
  };
  rec(0);
}

/** Nombre de solutions, borné par `limit` (défaut 2). */
export function solve(puzzle: PausaPuzzle, limit = 2): number {
  let count = 0;
  if (limit <= 0) {
    assertSize(puzzle.size);
    return 0;
  }
  search(puzzle, () => {
    count++;
    return count >= limit;
  });
  return count;
}

/** Première solution trouvée (indices de cases, une par ligne), ou null. */
export function solveOne(puzzle: PausaPuzzle): number[] | null {
  let found: number[] | null = null;
  search(puzzle, (cols) => {
    found = cols.map((c, r) => r * puzzle.size + c);
    return true;
  });
  return found;
}

/**
 * Puzzle complet à partir d'une disposition et de ses zones : on ajoute des repères (cases sans pupitre) dans un ordre
 * aléatoire jusqu'à l'unicité, puis on retire ceux qui sont devenus inutiles.
 */
function addClues(size: number, cols: readonly number[], zones: number[], rng: Rng): PausaPuzzle | null {
  const clues = new Array<number>(size * size).fill(-1);
  const candidates = rng.shuffle(
    Array.from({ length: size * size }, (_, i) => i).filter((i) => cols[Math.floor(i / size)] !== i % size),
  );
  const puzzle: PausaPuzzle = { size, zones, clues };
  const given: number[] = [];
  const unique = (): boolean => solve(puzzle, 2) === 1;
  for (const i of candidates) {
    clues[i] = around(size, cols, i);
    given.push(i);
    if (given.length >= MIN_CLUES && unique()) break;
  }
  if (!unique()) return null;
  for (const i of rng.shuffle(given.slice())) {
    if (given.length <= MIN_CLUES) break;
    const keep = clues[i] as number;
    clues[i] = -1;
    if (unique()) given.splice(given.indexOf(i), 1);
    else clues[i] = keep;
  }
  return puzzle;
}

export function generate(rng: Rng, size = DEFAULT_SIZE, maxAttempts = MAX_ATTEMPTS): PausaPuzzle {
  assertSize(size);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const cols = randomPlacement(size, rng);
    if (!cols) continue;
    const puzzle = addClues(size, cols, growZones(size, cols, rng), rng);
    if (puzzle) return puzzle;
  }
  if (size === DEFAULT_SIZE) {
    // Secours déterministe : le jeu reste toujours disponible.
    const f = rng.pick(FALLBACKS);
    return {
      size,
      zones: Array.from(f.zones, Number),
      clues: Array.from(f.clues, (ch) => (ch === '.' ? -1 : Number(ch))),
    };
  }
  throw new Error(`Pausa : aucun puzzle unique en ${maxAttempts} essais (taille ${size})`);
}

/**
 * `pieces` : indices de cases occupées par un pupitre. Retourne les cases en conflit : paires qui se voient (ligne,
 * colonne, section, voisinage), pupitre posé sur un repère, repère qui compte trop de pupitres voisins (ou pas
 * assez, une fois tous les pupitres posés).
 */
export function findConflicts(puzzle: PausaPuzzle, pieces: readonly number[]): Set<number> {
  const { size, zones, clues } = puzzle;
  const bad = new Set<number>();
  for (let a = 0; a < pieces.length; a++) {
    const p = pieces[a] as number;
    if ((clues[p] as number) >= 0) bad.add(p);
    for (let b = a + 1; b < pieces.length; b++) {
      const q = pieces[b] as number;
      const dr = Math.abs(Math.floor(p / size) - Math.floor(q / size));
      const dc = Math.abs((p % size) - (q % size));
      if (dr === 0 || dc === 0 || zones[p] === zones[q] || (dr <= 1 && dc <= 1)) {
        bad.add(p);
        bad.add(q);
      }
    }
  }
  clues.forEach((want, i) => {
    if (want < 0) return;
    const r = Math.floor(i / size);
    const c = i % size;
    const near = pieces.filter((p) => Math.abs(Math.floor(p / size) - r) <= 1 && Math.abs((p % size) - c) <= 1);
    if (near.length > want || (pieces.length === size && near.length < want)) {
      bad.add(i);
      for (const p of near) bad.add(p);
    }
  });
  return bad;
}

/** Résolu : `size` pupitres sans conflit (solution unique, donc c'est la solution). */
export function isSolved(puzzle: PausaPuzzle, pieces: readonly number[]): boolean {
  return pieces.length === puzzle.size && findConflicts(puzzle, pieces).size === 0;
}

/** Borne du journal de clics : sert aussi de limite de taille côté serveur. */
export const MAX_CLICKS = 1500;

/**
 * Rejoue un journal de clics (indices de cases) depuis une grille vide : chaque clic fait passer la case de vide à
 * croix, puis à pupitre, puis à vide. Renvoie les marques finales (0 vide, 1 croix, 2 pupitre), ou null si un clic est
 * hors grille, vise un repère ou est joué après la résolution (le jeu se verrouille alors).
 */
export function replayClicks(puzzle: PausaPuzzle, clicks: readonly number[]): number[] | null {
  if (clicks.length > MAX_CLICKS) return null;
  const marks = new Array<number>(puzzle.size * puzzle.size).fill(0);
  let solved = false;
  for (const i of clicks) {
    if (solved || !Number.isInteger(i) || i < 0 || i >= marks.length || (puzzle.clues[i] as number) >= 0) return null;
    marks[i] = ((marks[i] as number) + 1) % 3;
    solved = isSolved(puzzle, marks.flatMap((m, k) => (m === 2 ? [k] : [])));
  }
  return marks;
}
