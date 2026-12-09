import { createRng, type Rng } from '../../core/seed.js';
import { t } from '../../i18n/index.js';

/** Un îlot : case de la grille et nombre de ponts à poser (1 à 8). */
export interface Island {
  cell: number;
  count: number;
}

export interface PasserellesPuzzle {
  /** Côté de la grille (7 à 9 par défaut). */
  size: number;
  /** Îlots triés par case. */
  islands: Island[];
}

/** Liaison possible : deux îlots voisins sur une même ligne ou colonne, sans îlot entre eux. */
export interface Edge {
  /** Indices dans `puzzle.islands`, a < b. */
  a: number;
  b: number;
  /** Cases strictement entre les deux îlots (traversées par le pont). */
  cells: number[];
}

export const MIN_SIZE = 3;
export const MAX_BRIDGES = 2;
export const MAX_COUNT = 8;
/** Journal des actions : indices de liaisons (>= 0) et RESET. Borne aussi la taille côté serveur. */
export const MAX_ACTIONS = 1000;
/** Action « tout effacer ». */
export const RESET = -1;

const edgeCache = new WeakMap<PasserellesPuzzle, { edges: Edge[]; cross: number[][] }>();

function build(p: PasserellesPuzzle): { edges: Edge[]; cross: number[][] } {
  const cached = edgeCache.get(p);
  if (cached) return cached;
  const n = p.size;
  const at = new Map<number, number>();
  p.islands.forEach((isl, k) => at.set(isl.cell, k));
  const edges: Edge[] = [];
  p.islands.forEach((isl, a) => {
    const r = Math.floor(isl.cell / n);
    const c = isl.cell % n;
    // Voisin de droite puis du bas : le premier îlot rencontré.
    for (const [dr, dc] of [
      [0, 1],
      [1, 0],
    ] as const) {
      const cells: number[] = [];
      for (let rr = r + dr, cc = c + dc; rr < n && cc < n; rr += dr, cc += dc) {
        const cell = rr * n + cc;
        const b = at.get(cell);
        if (b !== undefined) {
          edges.push({ a, b, cells });
          break;
        }
        cells.push(cell);
      }
    }
  });
  const owners = new Map<number, number[]>();
  edges.forEach((e, k) => {
    for (const cell of e.cells) owners.set(cell, [...(owners.get(cell) ?? []), k]);
  });
  const cross: number[][] = edges.map(() => []);
  for (const list of owners.values()) {
    for (const x of list) for (const y of list) if (x !== y && !(cross[x] as number[]).includes(y)) (cross[x] as number[]).push(y);
  }
  const built = { edges, cross };
  edgeCache.set(p, built);
  return built;
}

/** Liaisons possibles du puzzle (ordre déterministe : le journal de coups s'y réfère). */
export function edgesOf(p: PasserellesPuzzle): readonly Edge[] {
  return build(p).edges;
}

/** Liaisons qui se croisent (indices), par liaison. */
export function crossingsOf(p: PasserellesPuzzle): readonly (readonly number[])[] {
  return build(p).cross;
}

/** Ponts posés sur chaque îlot. */
export function degrees(p: PasserellesPuzzle, bridges: readonly number[]): number[] {
  const deg = p.islands.map(() => 0);
  edgesOf(p).forEach((e, k) => {
    const w = bridges[k] ?? 0;
    deg[e.a] = (deg[e.a] as number) + w;
    deg[e.b] = (deg[e.b] as number) + w;
  });
  return deg;
}

/** Tous les îlots forment-ils un seul réseau avec les ponts posés ? */
export function isConnected(p: PasserellesPuzzle, bridges: readonly number[]): boolean {
  const count = p.islands.length;
  if (count === 0) return false;
  const parent = Array.from({ length: count }, (_, i) => i);
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r] as number;
    return r;
  };
  edgesOf(p).forEach((e, k) => {
    if ((bridges[k] ?? 0) > 0) parent[find(e.a)] = find(e.b);
  });
  const root = find(0);
  return p.islands.every((_, i) => find(i) === root);
}

/** Valeurs 0..2, bonne longueur, aucun croisement. */
export function isValidState(p: PasserellesPuzzle, bridges: readonly number[]): boolean {
  const edges = edgesOf(p);
  if (bridges.length !== edges.length) return false;
  if (!bridges.every((w) => Number.isInteger(w) && w >= 0 && w <= MAX_BRIDGES)) return false;
  const cross = crossingsOf(p);
  return bridges.every((w, k) => w === 0 || (cross[k] as number[]).every((o) => (bridges[o] as number) === 0));
}

/** Chaque îlot a son compte de ponts, sans croisement, et le réseau est d'un seul tenant. */
export function isSolved(p: PasserellesPuzzle, bridges: readonly number[]): boolean {
  if (!isValidState(p, bridges)) return false;
  const deg = degrees(p, bridges);
  return p.islands.every((isl, i) => deg[i] === isl.count) && isConnected(p, bridges);
}

/**
 * Joue sur la liaison `e` : 0 -> 1 -> 2 -> 0. Un pont ne peut pas être posé s'il en croise un autre.
 * Renvoie l'état (le même objet s'il est inchangé) et, si rien ne change, le message d'aide.
 */
export function cycleEdge(
  p: PasserellesPuzzle,
  bridges: readonly number[],
  e: number,
): { bridges: readonly number[]; changed: boolean; message: string } {
  const cur = bridges[e];
  if (cur === undefined || !Number.isInteger(e) || e < 0) return { bridges, changed: false, message: '' };
  if (cur === 0) {
    const blocked = (crossingsOf(p)[e] as number[]).some((o) => (bridges[o] as number) > 0);
    if (blocked) return { bridges, changed: false, message: t('passerelles.crossing') };
  }
  const next = bridges.slice();
  next[e] = (cur + 1) % (MAX_BRIDGES + 1);
  return { bridges: next, changed: true, message: '' };
}

/**
 * Rejoue un journal d'actions depuis un plan vide. Renvoie l'état final et le nombre de coups (chaque action qui
 * change un pont ; « tout effacer » ne compte pas), ou null si une action est sans effet, hors limites ou jouée
 * après la résolution.
 */
export function replayActions(
  p: PasserellesPuzzle,
  actions: readonly number[],
): { bridges: number[]; moves: number } | null {
  if (actions.length > MAX_ACTIONS) return null;
  let bridges: readonly number[] = edgesOf(p).map(() => 0);
  let moves = 0;
  for (const a of actions) {
    if (!Number.isInteger(a) || a < RESET) return null;
    if (a === RESET) {
      if (bridges.every((w) => w === 0)) return null;
      bridges = bridges.map(() => 0);
      continue;
    }
    if (isSolved(p, bridges)) return null;
    const r = cycleEdge(p, bridges, a);
    if (!r.changed) return null;
    bridges = r.bridges;
    moves++;
  }
  return { bridges: [...bridges], moves };
}

// --- Solveur : propagation des domaines + recherche, connexité vérifiée -------------------------------------

/**
 * Compte les solutions (bornées par `limit`) ; `collect` reçoit les solutions trouvées.
 * Domaine de chaque liaison : [lo, hi] dans 0..2 ; propagation par îlot (somme des ponts) et par croisement.
 */
function search(p: PasserellesPuzzle, limit: number, collect?: number[][]): number {
  const { islands } = p;
  const { edges, cross } = build(p);
  const E = edges.length;
  if (limit <= 0 || islands.length < 2) return 0;
  if (!islands.every((i) => Number.isInteger(i.count) && i.count >= 1 && i.count <= MAX_COUNT)) return 0;
  const incident: number[][] = islands.map(() => []);
  edges.forEach((e, k) => {
    (incident[e.a] as number[]).push(k);
    (incident[e.b] as number[]).push(k);
  });

  /** Réduit les domaines ; false si une contradiction apparaît. */
  const propagate = (lo: Int8Array, hi: Int8Array): boolean => {
    let changed = true;
    while (changed) {
      changed = false;
      for (let k = 0; k < E; k++) {
        if ((lo[k] as number) > 0) {
          for (const o of cross[k] as number[]) {
            if ((lo[o] as number) > 0) return false;
            if ((hi[o] as number) > 0) {
              hi[o] = 0;
              changed = true;
            }
          }
        }
      }
      for (let i = 0; i < islands.length; i++) {
        const inc = incident[i] as number[];
        let sumLo = 0;
        let sumHi = 0;
        for (const k of inc) {
          sumLo += lo[k] as number;
          sumHi += hi[k] as number;
        }
        const target = (islands[i] as Island).count;
        if (sumLo > target || sumHi < target) return false;
        for (const k of inc) {
          const newLo = Math.max(lo[k] as number, target - (sumHi - (hi[k] as number)));
          const newHi = Math.min(hi[k] as number, target - (sumLo - (lo[k] as number)));
          if (newLo > newHi) return false;
          if (newLo !== lo[k] || newHi !== hi[k]) {
            lo[k] = newLo;
            hi[k] = newHi;
            changed = true;
          }
        }
      }
    }
    return true;
  };

  /** Les îlots restent-ils reliables avec les liaisons encore possibles (hi > 0) ? */
  const reachable = (hi: Int8Array): boolean => {
    const parent = Array.from({ length: islands.length }, (_, i) => i);
    const find = (x: number): number => {
      let r = x;
      while (parent[r] !== r) r = parent[r] as number;
      return r;
    };
    edges.forEach((e, k) => {
      if ((hi[k] as number) > 0) parent[find(e.a)] = find(e.b);
    });
    const root = find(0);
    return islands.every((_, i) => find(i) === root);
  };

  let count = 0;
  const rec = (lo: Int8Array, hi: Int8Array): boolean => {
    if (!propagate(lo, hi) || !reachable(hi)) return false;
    // Liaison indéterminée : celle dont le domaine est le plus étroit d'abord, à défaut la première.
    let pick = -1;
    for (let k = 0; k < E; k++) {
      if (lo[k] !== hi[k]) {
        pick = k;
        break;
      }
    }
    if (pick < 0) {
      const sol = Array.from(lo);
      if (!isSolved(p, sol)) return false;
      count++;
      collect?.push(sol);
      return count >= limit;
    }
    for (let v = lo[pick] as number; v <= (hi[pick] as number); v++) {
      const l2 = lo.slice();
      const h2 = hi.slice();
      l2[pick] = v;
      h2[pick] = v;
      if (rec(l2, h2)) return true;
    }
    return false;
  };

  rec(new Int8Array(E), new Int8Array(E).fill(MAX_BRIDGES));
  return count;
}

/** Nombre de solutions, borné par `limit` (défaut 2) : 1 = unique. */
export function solve(p: PasserellesPuzzle, limit = 2): number {
  return search(p, limit);
}

/** Une solution (ponts par liaison) ou null. */
export function solveOne(p: PasserellesPuzzle): number[] | null {
  const out: number[][] = [];
  search(p, 1, out);
  return out[0] ?? null;
}

// --- Générateur ---------------------------------------------------------------------------------------------

const DIRS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/** Réseau connexe aléatoire : îlots posés de proche en proche, ponts simples ou doubles, sans croisement. */
function candidate(rng: Rng, n: number): PasserellesPuzzle | null {
  const target = rng.int(10, 16);
  // 0 libre, 1 îlot, 2 pont horizontal, 3 pont vertical
  const occ = new Array<number>(n * n).fill(0);
  const cells: number[] = [];
  const links: { a: number; b: number; w: number }[] = [];
  const first = rng.int(0, n * n - 1);
  occ[first] = 1;
  cells.push(first);

  const nearIsland = (cell: number): boolean => {
    const r = Math.floor(cell / n);
    const c = cell % n;
    return DIRS.some(([dr, dc]) => {
      const rr = r + dr;
      const cc = c + dc;
      return rr >= 0 && rr < n && cc >= 0 && cc < n && occ[rr * n + cc] === 1;
    });
  };

  for (let tries = 0; tries < 300 && cells.length < target; tries++) {
    const from = rng.pick(cells);
    const [dr, dc] = rng.pick(DIRS);
    const len = rng.int(2, 5);
    const r0 = Math.floor(from / n);
    const c0 = from % n;
    const rr = r0 + dr * len;
    const cc = c0 + dc * len;
    if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
    const between: number[] = [];
    for (let s = 1; s < len; s++) between.push((r0 + dr * s) * n + c0 + dc * s);
    const dest = rr * n + cc;
    if (occ[dest] !== 0 || nearIsland(dest) || between.some((x) => occ[x] !== 0)) continue;
    occ[dest] = 1;
    for (const x of between) occ[x] = dr === 0 ? 2 : 3;
    cells.push(dest);
    links.push({ a: from, b: dest, w: rng.next() < 0.4 ? 2 : 1 });
  }
  if (cells.length < 9) return null;

  // Boucles : ponts supplémentaires entre voisins alignés, quand le chemin est libre.
  const sorted = [...cells].sort((x, y) => x - y);
  const linked = new Set(links.map((l) => `${Math.min(l.a, l.b)}:${Math.max(l.a, l.b)}`));
  const extras: { a: number; b: number; between: number[]; horizontal: boolean }[] = [];
  for (const a of sorted) {
    const r = Math.floor(a / n);
    const c = a % n;
    for (const [dr, dc] of [
      [0, 1],
      [1, 0],
    ] as const) {
      const between: number[] = [];
      for (let rr = r + dr, cc = c + dc; rr < n && cc < n; rr += dr, cc += dc) {
        const cell = rr * n + cc;
        if (occ[cell] === 1) {
          if (!linked.has(`${a}:${cell}`)) extras.push({ a, b: cell, between, horizontal: dr === 0 });
          break;
        }
        between.push(cell);
      }
    }
  }
  for (const x of rng.shuffle(extras)) {
    if (rng.next() < 0.35 || x.between.some((cell) => occ[cell] !== 0)) continue;
    for (const cell of x.between) occ[cell] = x.horizontal ? 2 : 3;
    links.push({ a: x.a, b: x.b, w: rng.next() < 0.4 ? 2 : 1 });
  }

  const count = new Map<number, number>();
  for (const l of links) {
    count.set(l.a, (count.get(l.a) ?? 0) + l.w);
    count.set(l.b, (count.get(l.b) ?? 0) + l.w);
  }
  return { size: n, islands: sorted.map((cell) => ({ cell, count: count.get(cell) as number })) };
}

/** Nombre maximal de tentatives avant d'abandonner (jamais atteint en pratique : voir les tests d'unicité). */
const MAX_ATTEMPTS = 2000;

/**
 * Réseau aléatoire dont on ne garde que les comptes ; seuls les puzzles à solution unique sont retenus,
 * avec de nouvelles graines dérivées du PRNG tant que ce n'est pas le cas.
 */
export function generate(rng: Rng, size?: number): PasserellesPuzzle {
  const n = size ?? rng.int(7, 9);
  if (!Number.isInteger(n) || n < MIN_SIZE) throw new RangeError('size doit être un entier >= 3');
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const p = candidate(createRng(rng.int(0, 0x7fffffff)), n);
    if (p && solve(p, 2) === 1) return p;
  }
  throw new Error('Passerelles : aucun puzzle à solution unique trouvé');
}
