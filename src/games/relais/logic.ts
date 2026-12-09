import { t } from '../../i18n/index.js';
import type { Rng } from '../../core/seed.js';
import { ACCEPTED } from './accepted.js';
import { COMMON } from './common.js';

export interface RelaisPuzzle {
  start: string;
  end: string;
  /** Longueur du plus court chemin, en étapes (nombre de mots à ajouter). */
  optimal: number;
}

export const MIN_STEPS = 4;
export const MAX_STEPS = 6;
const MAX_ATTEMPTS = 200;

/** Mots acceptés en saisie (et sommets du graphe) ; les mots courants servent seuls de puzzle. */
const WORD_SET: ReadonlySet<string> = new Set(ACCEPTED);
const COMMON_SET: ReadonlySet<string> = new Set(COMMON);

export function isKnownWord(word: string): boolean {
  return WORD_SET.has(word);
}

/** Normalise une saisie : majuscules, sans accents ni espaces. */
export function normalize(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function differsByOneLetter(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  return diff === 1;
}

/** Valide une étape `from` → `to` : renvoie un message d'erreur, ou null si valide. */
export function validateStep(from: string, to: string): string | null {
  if (!/^[A-Z]{4}$/.test(to)) return t('relais.err.length');
  if (to === from) return t('relais.err.same');
  if (!differsByOneLetter(from, to)) return t('relais.err.oneLetter');
  if (!WORD_SET.has(to)) return t('relais.err.unknown', { word: to });
  return null;
}

let neighborsCache: Map<string, string[]> | null = null;

function neighbors(): Map<string, string[]> {
  if (neighborsCache) return neighborsCache;
  const buckets = new Map<string, string[]>();
  for (const w of ACCEPTED) {
    for (let i = 0; i < 4; i++) {
      const key = `${w.slice(0, i)}_${w.slice(i + 1)}`;
      const list = buckets.get(key);
      if (list) list.push(w);
      else buckets.set(key, [w]);
    }
  }
  const map = new Map<string, string[]>();
  for (const w of ACCEPTED) {
    const out: string[] = [];
    for (let i = 0; i < 4; i++) {
      for (const n of buckets.get(`${w.slice(0, i)}_${w.slice(i + 1)}`) ?? []) {
        if (n !== w) out.push(n);
      }
    }
    map.set(w, out);
  }
  neighborsCache = map;
  return map;
}

interface BfsResult {
  dist: Map<string, number>;
  count: Map<string, number>;
}

/** BFS depuis `start` : distance et nombre de plus courts chemins (plafonné à `limit`). */
function bfs(start: string, limit: number): BfsResult {
  if (limit <= 0) return { dist: new Map(), count: new Map() };
  const graph = neighbors();
  const dist = new Map<string, number>([[start, 0]]);
  const count = new Map<string, number>([[start, 1]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head] as string;
    const du = dist.get(u) as number;
    const cu = count.get(u) as number;
    for (const v of graph.get(u) ?? []) {
      const dv = dist.get(v);
      if (dv === undefined) {
        dist.set(v, du + 1);
        count.set(v, Math.min(cu, limit));
        queue.push(v);
      } else if (dv === du + 1) {
        count.set(v, Math.min((count.get(v) as number) + cu, limit));
      }
    }
  }
  return { dist, count };
}

/** Longueur du plus court chemin (en étapes), ou -1 s'il n'y en a pas. */
export function shortestLength(start: string, end: string): number {
  if (!WORD_SET.has(start) || !WORD_SET.has(end)) return -1;
  return bfs(start, 1).dist.get(end) ?? -1;
}

/** Nombre de plus courts chemins entre départ et arrivée, plafonné à `limit`. */
export function countShortestPaths(start: string, end: string, limit = 2): number {
  if (limit <= 0 || !WORD_SET.has(start) || !WORD_SET.has(end)) return 0;
  return bfs(start, limit).count.get(end) ?? 0;
}

/** Reconstruit l'unique plus court chemin (start → end) à partir des distances d'un BFS. */
function uniquePath(end: string, dist: Map<string, number>): string[] {
  const graph = neighbors();
  const path = [end];
  let node = end;
  for (let d = dist.get(end) as number; d > 0; d--) {
    node = (graph.get(node) ?? []).find((n) => dist.get(n) === d - 1) as string;
    path.push(node);
  }
  return path.reverse();
}

/** Arrivées possibles depuis `start` : chemin unique de 4 à 6 étapes, entièrement en mots courants. */
function candidatesFrom(start: string): string[] {
  const { dist, count } = bfs(start, 2);
  const out: string[] = [];
  for (const [w, d] of dist) {
    if (d < MIN_STEPS || d > MAX_STEPS || count.get(w) !== 1 || !COMMON_SET.has(w)) continue;
    if (uniquePath(w, dist).every((x) => COMMON_SET.has(x))) out.push(w);
  }
  return out.sort();
}

/** Génère un couple départ/arrivée dont le plus court chemin (4 à 6 étapes) est unique et courant. */
export function generate(rng: Rng): RelaisPuzzle {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const start = rng.pick(COMMON);
    const candidates = candidatesFrom(start);
    if (candidates.length > 0) {
      const end = rng.pick(candidates);
      return { start, end, optimal: shortestLength(start, end) };
    }
  }
  // Repli déterministe (jamais atteint avec le dictionnaire actuel) : parcours depuis un point aléatoire.
  const offset = rng.int(0, COMMON.length - 1);
  for (let k = 0; k < COMMON.length; k++) {
    const start = COMMON[(offset + k) % COMMON.length] as string;
    const candidates = candidatesFrom(start);
    if (candidates.length > 0) {
      const end = candidates[0] as string;
      return { start, end, optimal: shortestLength(start, end) };
    }
  }
  throw new Error('Relais : aucun couple valide dans le dictionnaire');
}

export function solve(puzzle: RelaisPuzzle, limit = 2): number {
  return countShortestPaths(puzzle.start, puzzle.end, limit);
}
