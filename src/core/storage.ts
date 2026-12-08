/** Sauvegarde de progression par jeu et par jour (localStorage, tolérant aux pannes). */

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

const PREFIX = 'interlude:v1:';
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

export function saveProgress(
  gameId: string,
  day: string,
  progress: Progress,
  store: KeyValueStore = defaultStore(),
): boolean {
  return writeJson(store, progressKey(gameId, day), progress);
}

// --- Série de jours (streak) -------------------------------------------------

export interface StreakData {
  /** Dernier jour résolu (YYYY-MM-DD). */
  last: string;
  /** Longueur de la série en cours à ce jour. */
  count: number;
}

const streakKey = `${PREFIX}streak`;

/** Jour précédent d'une clé YYYY-MM-DD (UTC). */
export function previousDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function parseStreak(v: unknown): StreakData | null {
  if (!isRecord(v)) return null;
  const { last, count } = v;
  if (typeof last !== 'string' || !DAY_RE.test(last)) return null;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) return null;
  return { last, count };
}

/** Série valide à la date `today` : conservée si le dernier jour résolu est aujourd'hui ou hier. */
export function getStreak(today: string, store: KeyValueStore = defaultStore()): number {
  const data = parseStreak(readJson(store, streakKey));
  if (!data) return 0;
  return data.last === today || data.last === previousDay(today) ? data.count : 0;
}

/** Enregistre un jour résolu (au moins un jeu) et renvoie la série à jour. */
export function recordSolvedDay(day: string, store: KeyValueStore = defaultStore()): number {
  const data = parseStreak(readJson(store, streakKey));
  let count = 1;
  if (data) {
    if (data.last === day) return data.count;
    if (data.last === previousDay(day)) count = data.count + 1;
    else if (data.last > day) return data.count; // horloge en retard : on ne régresse pas
  }
  writeJson(store, streakKey, { last: day, count });
  return count;
}
