import type { Rng } from '../../core/seed.js';

/** Case ordinaire du souffle. */
export const FREE = 0;
/** Pause : le souffle la traverse tout droit (il ne tourne pas sur cette case). */
export const PAUSE = 1;
/** Virage : le souffle tourne sur cette case (il ne la traverse pas tout droit). */
export const TURN = 2;

export interface RespirePuzzle {
  /** Côté de la grille (5 ou 6 par défaut). */
  size: number;
  /** Repères donnés, ligne par ligne : 0 = case libre, sinon 1..k (tous présents une fois). */
  numbers: number[];
  /**
   * Contraintes de trajectoire, ligne par ligne : `PAUSE` (traversée tout droit) ou `TURN` (virage). Elles ne portent
   * que sur les cases intérieures du tracé : jamais sur un repère. Absent = aucune contrainte.
   */
  kinds?: number[];
}

/** Nombre minimal de pauses et virages d'un puzzle généré : la nouvelle règle est toujours présente. */
export const MIN_KINDS = 5;

export const MIN_SIZE = 3;

/** Contrainte de la case `i` (FREE si le puzzle n'en porte pas). */
export function kindAt(puzzle: RespirePuzzle, i: number): number {
  return puzzle.kinds?.[i] ?? FREE;
}

/** La contrainte `kind` est-elle respectée quand le souffle passe de `a` à `b` puis à `c` (cases voisines) ? */
export function kindOk(kind: number, a: number, b: number, c: number): boolean {
  if (kind === PAUSE) return b - a === c - b;
  if (kind === TURN) return b - a !== c - b;
  return true;
}

function assertPuzzle(p: RespirePuzzle): number {
  const { size: n, numbers } = p;
  if (!Number.isInteger(n) || n < MIN_SIZE) throw new RangeError('size doit être un entier >= 3');
  if (numbers.length !== n * n) throw new RangeError(`numbers doit contenir ${n * n} cases`);
  if (p.kinds && p.kinds.length !== n * n) throw new RangeError(`kinds doit contenir ${n * n} cases`);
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

/** Le tracé est-il valide (cases distinctes, adjacentes, numéros croisés dans l'ordre, pauses et virages respectés) ? */
export function isValidPath(puzzle: RespirePuzzle, path: readonly number[]): boolean {
  const { size: n, numbers } = puzzle;
  const seen = new Set<number>();
  let next = 1;
  for (let k = 0; k < path.length; k++) {
    const i = path[k] as number;
    if (!Number.isInteger(i) || i < 0 || i >= n * n || seen.has(i)) return false;
    if (k > 0 && !areAdjacent(path[k - 1] as number, i, n)) return false;
    seen.add(i);
    // La case précédente n'est plus une extrémité : sa pause ou son virage se juge maintenant.
    if (k >= 2 && !kindOk(kindAt(puzzle, path[k - 1] as number), path[k - 2] as number, path[k - 1] as number, i)) return false;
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
 * Parcourt les solutions. Le chemin part de la case 1, franchit les numéros dans l'ordre, couvre toute la grille,
 * traverse les pauses tout droit, tourne sur les virages et finit sur le dernier numéro. Arrêt quand `onSolution`
 * renvoie true. Renvoie 0 si le puzzle est mal formé (sans solution), sinon 1.
 */
function search(puzzle: RespirePuzzle, onSolution: (path: readonly number[]) => boolean): void {
  const k = assertPuzzle(puzzle);
  const { size: n, numbers } = puzzle;
  const total = n * n;
  const cellOf: number[] = new Array<number>(k + 1).fill(-1);
  for (let i = 0; i < total; i++) {
    const v = numbers[i] as number;
    if (v < 0 || !Number.isInteger(v)) return;
    if (v > 0) {
      if (cellOf[v] !== -1) return; // numéro en double
      cellOf[v] = i;
    }
  }
  if (k < 1) return;
  for (let v = 1; v <= k; v++) if (cellOf[v] === -1) return; // numéro manquant

  const nb: number[][] = Array.from({ length: total }, (_, i) => neighbors(i, n));
  const visited = new Array<boolean>(total).fill(false);
  const endCell = cellOf[k] as number;
  const startCell = cellOf[1] as number;
  if (startCell === endCell) return;
  const path: number[] = [startCell];

  /** Cases libres restantes : connexes depuis la tête et sans cul-de-sac autre que l'arrivée. */
  const mark = new Int32Array(total);
  let tick = 0;
  const feasible = (head: number, remaining: number): boolean => {
    if (remaining === 0) return true;
    tick++;
    const reached = [head];
    mark[head] = tick;
    for (let s = 0; s < reached.length; s++) {
      for (const w of nb[reached[s] as number] as number[]) {
        if (!visited[w] && mark[w] !== tick) {
          mark[w] = tick;
          reached.push(w);
        }
      }
    }
    if (reached.length - 1 !== remaining) return false;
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

  /** `steps` = nombre de cases déjà visitées (tête incluse) ; `prev` = case avant la tête (-1 au départ). */
  const rec = (head: number, prev: number, steps: number, nextNum: number): boolean => {
    if (steps === total) return onSolution(path);
    for (const w of nb[head] as number[]) {
      if (visited[w]) continue;
      const v = numbers[w] as number;
      if (v !== 0 && v !== nextNum) continue;
      if (w === endCell && steps !== total - 1) continue;
      if (prev >= 0 && !kindOk(kindAt(puzzle, head), prev, head, w)) continue;
      visited[w] = true;
      path.push(w);
      if (feasible(w, total - steps - 1) && rec(w, head, steps + 1, v !== 0 ? nextNum + 1 : nextNum)) return true;
      path.pop();
      visited[w] = false;
    }
    return false;
  };

  visited[startCell] = true;
  if (feasible(startCell, total - 1)) rec(startCell, -1, 1, 2);
}

/** Nombre de solutions, borné par `limit` (défaut 2). */
export function solve(puzzle: RespirePuzzle, limit = 2): number {
  assertPuzzle(puzzle);
  if (limit <= 0) return 0;
  let count = 0;
  search(puzzle, () => {
    count++;
    return count >= limit;
  });
  return count;
}

/** Première solution trouvée (suite de cases), ou null. */
export function solveOne(puzzle: RespirePuzzle): number[] | null {
  let found: number[] | null = null;
  search(puzzle, (path) => {
    found = path.slice();
    return true;
  });
  return found;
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

/** Un repère du puzzle : un numéro (`n`) ou une contrainte pause/virage (`m`) à la position `pos` du tracé caché. */
interface Hint {
  type: 'n' | 'm';
  pos: number;
}

/**
 * Chemin aléatoire dont les extrémités sont numérotées, puis ajout de repères (numéros, pauses, virages) dans un ordre
 * aléatoire jusqu'à l'unicité, retrait de ceux devenus inutiles, et au moins `MIN_KINDS` contraintes de trajectoire.
 */
export function generate(rng: Rng, size?: number): RespirePuzzle {
  const n = size ?? rng.int(5, 6);
  if (!Number.isInteger(n) || n < MIN_SIZE) throw new RangeError('size doit être un entier >= 3');
  const total = n * n;
  const path = randomHamiltonianPath(rng, n);
  /** Pause si le tracé caché passe tout droit sur la case `pos`, virage sinon (cases intérieures seulement). */
  const kindOfPos = (pos: number): number =>
    kindOk(PAUSE, path[pos - 1] as number, path[pos] as number, path[pos + 1] as number) ? PAUSE : TURN;
  const build = (hints: readonly Hint[]): RespirePuzzle => {
    const waypoints = [0, total - 1, ...hints.filter((h) => h.type === 'n').map((h) => h.pos)];
    const numbers = numbersFromWaypoints(total, path, waypoints);
    const kinds = new Array<number>(total).fill(FREE);
    for (const h of hints) {
      if (h.type === 'm' && !waypoints.includes(h.pos)) kinds[path[h.pos] as number] = kindOfPos(h.pos);
    }
    return { size: n, numbers, kinds };
  };
  const unique = (hints: readonly Hint[]): boolean => solve(build(hints), 2) === 1;
  /** Nombre de contraintes réellement présentes (une pause sur un repère numéroté est ignorée). */
  const marks = (hints: readonly Hint[]): number => build(hints).kinds?.filter((k) => k !== FREE).length ?? 0;

  const pool = rng.shuffle(
    Array.from({ length: total - 2 }, (_, k) => k + 1).flatMap((pos): Hint[] => [
      { type: 'n', pos },
      { type: 'm', pos },
    ]),
  );
  let hints: Hint[] = [];
  while (!unique(hints)) {
    const next = pool.pop();
    if (next === undefined) break; // tout est numéroté : unique par construction
    hints.push(next);
  }
  for (const h of rng.shuffle(hints.slice())) {
    if (h.type === 'm' && marks(hints) <= MIN_KINDS) continue;
    const without = hints.filter((x) => x !== h);
    if (unique(without)) hints = without;
  }
  // Les pauses et virages sont la nouveauté du jeu : on en garantit un minimum.
  for (const h of pool.filter((x) => x.type === 'm')) {
    if (marks(hints) >= MIN_KINDS) break;
    hints.push(h);
  }
  return build(hints);
}

/** Actions du journal en plus des cases (indices >= 0) : annuler le dernier pas, tout effacer. */
export const UNDO = -1;
export const RESET = -2;
/** Borne du journal d'actions : sert aussi de limite de taille côté serveur. */
export const MAX_ACTIONS = 2000;

/** Prochain numéro à franchir pour ce tracé. */
export function nextNumber(puzzle: RespirePuzzle, path: readonly number[]): number {
  let next = 1;
  for (const i of path) if ((puzzle.numbers[i] as number) !== 0) next++;
  return next;
}

/**
 * Joue sur la case `i` : démarrer sur le 1, étendre depuis l'extrémité, ou revenir en arrière sur une case du tracé.
 * Renvoie le nouveau tracé (le même objet s'il est inchangé) et, si rien ne change, le message d'aide à afficher.
 */
export function stepPath(
  puzzle: RespirePuzzle,
  path: readonly number[],
  i: number,
): { path: readonly number[]; changed: boolean; message: string } {
  const n = puzzle.size;
  const k = maxNumber(puzzle.numbers);
  const v = puzzle.numbers[i] as number | undefined;
  const same = (message: string) => ({ path, changed: false, message });
  if (v === undefined) return same('');
  if (path.length === 0) {
    return v === 1 ? { path: [i], changed: true, message: '' } : same('Le tracé commence sur la case 1.');
  }
  const head = path[path.length - 1] as number;
  if (i === head) return same('');
  const at = path.indexOf(i);
  if (at >= 0) return { path: path.slice(0, at + 1), changed: true, message: '' };
  if (!areAdjacent(head, i, n)) return same('Prolongez le tracé depuis son extrémité, case voisine.');
  const next = nextNumber(puzzle, path);
  if (v !== 0 && v !== next) return same(`Passez d’abord par le numéro ${next}.`);
  if (path.length >= 2) {
    const kind = kindAt(puzzle, head);
    if (!kindOk(kind, path[path.length - 2] as number, head, i)) {
      return same(kind === PAUSE ? 'Une pause se traverse tout droit.' : 'Sur un virage, le souffle doit tourner.');
    }
  }
  if (v === k && path.length !== n * n - 1) return same(`Le ${k} termine le tracé : couvrez d’abord toutes les autres cases.`);
  return { path: [...path, i], changed: true, message: '' };
}

/**
 * Rejoue un journal d'actions depuis une grille vide. Renvoie le tracé final et le nombre de coups (chaque action qui
 * change le tracé, annulation comprise ; « tout effacer » ne compte pas), ou null si une action est sans effet ou
 * jouée après la résolution (le jeu se verrouille alors, sauf « tout effacer »).
 */
export function replayActions(
  puzzle: RespirePuzzle,
  actions: readonly number[],
): { path: number[]; moves: number } | null {
  if (actions.length > MAX_ACTIONS) return null;
  let path: readonly number[] = [];
  let moves = 0;
  for (const a of actions) {
    if (!Number.isInteger(a) || a < RESET) return null;
    if (a === RESET) {
      if (path.length === 0) return null;
      path = [];
      continue;
    }
    if (isSolved(puzzle, path)) return null;
    if (a === UNDO) {
      if (path.length === 0) return null;
      path = path.slice(0, -1);
    } else {
      const r = stepPath(puzzle, path, a);
      if (!r.changed) return null;
      path = r.path;
    }
    moves++;
  }
  return { path: [...path], moves };
}
