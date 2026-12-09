/** Sauvegarde de progression par jeu et par jour (localStorage, tolérant aux pannes). */

import { type PlayMode, isPlayMode } from './play-mode';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface Progress {
  solved: boolean;
  /** Temps cumulé en ms. */
  timeMs: number;
  moves: number;
  /** Partie terminée sans succès (absent = non). */
  failed?: boolean;
  /** État libre du jeu (sérialisable) pour reprendre une partie. */
  state?: unknown;
}

export const STORAGE_PREFIX = 'interlude:v1:';
const PREFIX = STORAGE_PREFIX;
const progressKey = (gameId: string, day: string): string => `${PREFIX}progress:${gameId}:${day}`;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** localStorage si disponible et utilisable, sinon un stockage mémoire. */
export function defaultStore(): KeyValueStore {
  try {
    const ls = globalThis.localStorage;
    const probe = `${PREFIX}probe`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return createMemoryStore();
  }
}

export function createMemoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readJson(store: KeyValueStore, key: string): unknown {
  try {
    const raw = store.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function writeJson(store: KeyValueStore, key: string, value: unknown): boolean {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function parseProgress(v: unknown): Progress | null {
  if (!isRecord(v)) return null;
  const { solved, timeMs, moves, state, failed } = v;
  if (typeof solved !== 'boolean') return null;
  if (typeof timeMs !== 'number' || !Number.isFinite(timeMs) || timeMs < 0) return null;
  if (typeof moves !== 'number' || !Number.isInteger(moves) || moves < 0) return null;
  if (failed !== undefined && typeof failed !== 'boolean') return null;
  const out: Progress = { solved, timeMs, moves };
  // solved l'emporte : une progression ne peut pas être à la fois résolue et ratée.
  if (failed === true && !solved) out.failed = true;
  if (state !== undefined) out.state = state;
  return out;
}

export function loadProgress(
  gameId: string,
  day: string,
  store: KeyValueStore = defaultStore(),
): Progress | null {
  return parseProgress(readJson(store, progressKey(gameId, day)));
}

const isTerminal = (p: Progress): boolean => p.solved || p.failed === true;

/**
 * Fusion de deux progressions du même jeu/jour (onglets multiples) : une issue terminale l'emporte
 * sur une progression en cours ; résolu l'emporte sur raté ; deux résolus gardent le meilleur temps.
 * Pour deux progressions en cours (ou deux ratées), `incoming` fait foi.
 */
export function mergeProgress(existing: Progress | null, incoming: Progress): Progress {
  if (!existing) return incoming;
  const eTerm = isTerminal(existing);
  const iTerm = isTerminal(incoming);
  if (eTerm && !iTerm) return existing;
  if (!eTerm || !iTerm) return incoming;
  if (existing.solved && incoming.solved) return incoming.timeMs < existing.timeMs ? incoming : existing;
  if (existing.solved) return existing;
  return incoming;
}

export function saveProgress(
  gameId: string,
  day: string,
  progress: Progress,
  store: KeyValueStore = defaultStore(),
): boolean {
  const key = progressKey(gameId, day);
  return writeJson(store, key, mergeProgress(parseProgress(readJson(store, key)), progress));
}

// --- Solution (classement vérifié) -------------------------------------------

const solutionKey = (gameId: string, day: string): string => `${PREFIX}solution:${gameId}:${day}`;

/**
 * État final d'une partie résolue, conservé pour l'envoyer au serveur (qui le rejoue) même après un rechargement.
 * Le premier état enregistré fait foi.
 */
export function saveSolution(
  gameId: string,
  day: string,
  solution: unknown,
  store: KeyValueStore = defaultStore(),
): boolean {
  if (solution === undefined) return false;
  const key = solutionKey(gameId, day);
  if (readJson(store, key) !== null) return true;
  return writeJson(store, key, solution);
}

export function loadSolution(gameId: string, day: string, store: KeyValueStore = defaultStore()): unknown {
  return readJson(store, solutionKey(gameId, day)) ?? undefined;
}

// --- Série de jours (streak) -------------------------------------------------

/** Ancien format (v1 initial) : conservé en lecture pour migrer. */
interface LegacyStreak {
  last: string;
  count: number;
}

const streakKey = `${PREFIX}streak`;
const daysKey = `${PREFIX}solved-days`;
/** Nombre maximal de jours résolus conservés. */
export const MAX_SOLVED_DAYS = 400;

/** Jour précédent d'une clé YYYY-MM-DD (UTC). */
export function previousDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function parseLegacy(v: unknown): LegacyStreak | null {
  if (!isRecord(v)) return null;
  const { last, count } = v;
  if (typeof last !== 'string' || !DAY_RE.test(last)) return null;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) return null;
  return { last, count };
}

/** Jours résolus : tableau trié, dédoublonné, borné ; toute entrée invalide est ignorée. */
function normalizeDays(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const valid = v.filter((d): d is string => typeof d === 'string' && DAY_RE.test(d));
  return [...new Set(valid)].sort().slice(-MAX_SOLVED_DAYS);
}

function loadSolvedDays(store: KeyValueStore): string[] {
  const days = normalizeDays(readJson(store, daysKey));
  if (days.length > 0) return days;
  // Migration depuis l'ancien format { last, count } (ou récupération si la liste est perdue).
  const legacy = parseLegacy(readJson(store, streakKey));
  if (!legacy) return [];
  const out: string[] = [];
  let d = legacy.last;
  for (let i = 0; i < Math.min(legacy.count, MAX_SOLVED_DAYS); i++) {
    out.unshift(d);
    d = previousDay(d);
  }
  return out;
}

/** Série de jours consécutifs se terminant à `end` (0 si `end` n'est pas résolu). */
function streakEndingAt(set: ReadonlySet<string>, end: string): number {
  let count = 0;
  for (let d = end; set.has(d); d = previousDay(d)) count++;
  return count;
}

/** Série valide à la date `today` : conservée si le dernier jour résolu est aujourd'hui ou hier. */
export function getStreak(today: string, store: KeyValueStore = defaultStore()): number {
  const set = new Set(loadSolvedDays(store));
  return set.has(today) ? streakEndingAt(set, today) : streakEndingAt(set, previousDay(today));
}

/**
 * Enregistre un jour résolu (au moins un jeu) et renvoie la série à jour. Idempotent ; la série est
 * recalculée à partir de l'ensemble des jours résolus, donc une écriture perdue se rattrape.
 */
export function recordSolvedDay(day: string, store: KeyValueStore = defaultStore()): number {
  const days = loadSolvedDays(store);
  const next = days.includes(day) ? days : normalizeDays([...days, day]);
  writeJson(store, daysKey, next);
  const set = new Set(next);
  const latest = next[next.length - 1] as string;
  const count = streakEndingAt(set, latest);
  // Résumé compatible avec l'ancien format (lecteurs externes, retour arrière).
  writeJson(store, streakKey, { last: latest, count });
  return count;
}

// --- Mode détendu (WCAG 2.2.1) -----------------------------------------------

const relaxedPrefKey = `${PREFIX}relaxed`;
const modeKey = (gameId: string, day: string): string => `${PREFIX}mode:${gameId}:${day}`;

/** Préférence « Mode détendu » (désactivée par défaut). Elle ne vaut que pour les parties pas encore commencées. */
export function isRelaxedPreferred(store: KeyValueStore = defaultStore()): boolean {
  try {
    return store.getItem(relaxedPrefKey) === 'on';
  } catch {
    return false;
  }
}

export function setRelaxedPreferred(on: boolean, store: KeyValueStore = defaultStore()): void {
  try {
    store.setItem(relaxedPrefKey, on ? 'on' : 'off');
  } catch {
    /* stockage indisponible : la préférence ne sera pas conservée */
  }
}

/** Mode verrouillé d'une partie du jour (fixé au premier coup), ou null tant qu'elle n'a pas commencé. */
export function loadMode(gameId: string, day: string, store: KeyValueStore = defaultStore()): PlayMode | null {
  try {
    const raw = store.getItem(modeKey(gameId, day));
    return isPlayMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Verrouille le mode d'une partie du jour : le premier enregistrement fait foi (on ne passe pas de classé à détendu en cours de partie). */
export function saveMode(gameId: string, day: string, mode: PlayMode, store: KeyValueStore = defaultStore()): void {
  if (loadMode(gameId, day, store) !== null) return;
  try {
    store.setItem(modeKey(gameId, day), mode);
  } catch {
    /* ignoré */
  }
}
