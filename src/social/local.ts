/** Adaptateur local du TeamBackend : localStorage, espace `interlude:v1:team:*`. */

import { cyrb53, dayKey } from '../core/seed';
import { getStreak } from '../core/storage';
import type {
  Challenge,
  ChallengeInput,
  ChallengePage,
  ChallengePageRequest,
  ChallengeResponse,
  ChallengeStatus,
  Entry,
  FeedItem,
  Player,
  ResultSubmission,
  Streaks,
  TeamBackend,
} from './backend';
import { CHALLENGE_PAGE_DEFAULT, CHALLENGE_PAGE_MAX } from './backend';
import { encodeChallenge } from './challenge';
import { judge, rankEntries } from './ranking';
import { NAMESPACE, type FullStore } from './store';
import {
  cleanText,
  isDay,
  isGameId,
  isId,
  isMoves,
  isRecord,
  isTimeMs,
  MAX_NAME,
  MAX_TEXT,
  newId,
  onlyKeys,
  parsePlayer,
  parseScore,
  sanitizeName,
} from './validate';

const TEAM = `${NAMESPACE}team:`;
const PLAYER_KEY = `${TEAM}player`;
const BEST_KEY = `${TEAM}best`;
const FEED_KEY = `${TEAM}feed`;
const CHALLENGES_KEY = `${TEAM}challenges`;
const resultsKey = (gameId: string, date: string): string => `${TEAM}results:${date}:${gameId}`;

export const MAX_ENTRIES_PER_BOARD = 200;
export const MAX_FEED = 50;
export const MAX_CHALLENGES = 50;

function encodePageCursor(c: { createdAt: string; id: string }): string {
  const b64 = btoa(JSON.stringify({ createdAt: c.createdAt, id: c.id }));
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodePageCursor(raw: string): { createdAt: string; id: string } | null {
  if (!/^[A-Za-z0-9_-]{1,300}$/.test(raw)) return null;
  try {
    const v: unknown = JSON.parse(atob(raw.replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof v !== 'object' || v === null) return null;
    const { createdAt, id } = v as Record<string, unknown>;
    return typeof createdAt === 'string' && typeof id === 'string' ? { createdAt, id } : null;
  } catch {
    return null;
  }
}

function readJson(store: FullStore, key: string): unknown {
  try {
    const raw = store.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function writeJson(store: FullStore, key: string, value: unknown): void {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    /* stockage plein ou indisponible : on ignore, l'app reste utilisable */
  }
}

// --- Identité locale ---------------------------------------------------------

export function getPlayer(store: FullStore): Player | null {
  return parsePlayer(readJson(store, PLAYER_KEY));
}

/** Pseudonyme local : lu, ou créé (« Joueur-xxxx ») à la première utilisation. */
export function ensurePlayer(store: FullStore): Player {
  const existing = getPlayer(store);
  if (existing) return existing;
  const id = newId().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 36) || String(Date.now());
  const player: Player = { id, displayName: `Joueur-${id.slice(0, 4)}` };
  writeJson(store, PLAYER_KEY, player);
  return player;
}

/** Change le pseudonyme (l'identifiant reste). Renvoie null si le pseudonyme est invalide. */
export function setDisplayName(store: FullStore, name: unknown): Player | null {
  const clean = sanitizeName(name);
  if (clean === null) return null;
  const player: Player = { ...ensurePlayer(store), displayName: clean };
  writeJson(store, PLAYER_KEY, player);
  return player;
}

// --- Lecture tolérante -------------------------------------------------------

function parseEntry(v: unknown): Entry | null {
  if (!isRecord(v) || !onlyKeys(v, ['player', 'timeMs', 'moves', 'solved'])) return null;
  const player = parsePlayer(v['player']);
  const { timeMs, moves, solved } = v;
  if (!player || !isTimeMs(timeMs) || !isMoves(moves) || typeof solved !== 'boolean') return null;
  return { player, timeMs, moves, solved };
}

function parseList<T>(v: unknown, parse: (x: unknown) => T | null, max: number): T[] {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const item of v.slice(0, max)) {
    const p = parse(item);
    if (p) out.push(p);
  }
  return out;
}

function parseResponse(v: unknown): ChallengeResponse | null {
  if (!isRecord(v) || !onlyKeys(v, ['timeMs', 'moves', 'solved'])) return null;
  const { timeMs, moves, solved } = v;
  return isTimeMs(timeMs) && isMoves(moves) && typeof solved === 'boolean' ? { timeMs, moves, solved } : null;
}

const STATUSES: readonly ChallengeStatus[] = ['pending', 'won', 'lost', 'draw'];

function parseChallenge(v: unknown): Challenge | null {
  if (!isRecord(v) || !onlyKeys(v, ['id', 'createdAt', 'status', 'response', 'gameId', 'date', 'from', 'toName', 'target'])) {
    return null;
  }
  const { id, createdAt, status, gameId, date, toName } = v;
  const from = parsePlayer(v['from']);
  const target = parseScore(v['target']);
  if (!isId(id) || typeof createdAt !== 'string' || createdAt.length > 40) return null;
  if (typeof status !== 'string' || !STATUSES.includes(status as ChallengeStatus)) return null;
  if (!isGameId(gameId) || !isDay(date) || !from || !target) return null;
  const out: Challenge = { id, createdAt, status: status as ChallengeStatus, gameId, date, from, target };
  if (typeof toName === 'string' && cleanText(toName, MAX_NAME)) out.toName = cleanText(toName, MAX_NAME);
  if (v['response'] !== undefined) {
    const response = parseResponse(v['response']);
    if (!response) return null;
    out.response = response;
  }
  return out;
}

function parseFeed(v: unknown): FeedItem | null {
  if (!isRecord(v) || !onlyKeys(v, ['at', 'player', 'text'])) return null;
  const player = parsePlayer(v['player']);
  const { at, text } = v;
  if (!player || typeof at !== 'string' || at.length > 40 || typeof text !== 'string') return null;
  const clean = cleanText(text, MAX_TEXT);
  return clean ? { at, player, text: clean } : null;
}

// --- Adaptateur --------------------------------------------------------------

export class LocalTeamBackend implements TeamBackend {
  constructor(
    private readonly store: FullStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async submitResult(r: ResultSubmission): Promise<void> {
    const player = parsePlayer(r.player);
    if (!player || !isGameId(r.gameId) || !isDay(r.date) || !isTimeMs(r.timeMs) || !isMoves(r.moves)) {
      throw new RangeError('Résultat invalide');
    }
    const key = resultsKey(r.gameId, r.date);
    const entries = parseList(readJson(this.store, key), parseEntry, MAX_ENTRIES_PER_BOARD);
    // Un seul résultat par joueur, jeu et jour : le premier fait foi.
    if (!entries.some((e) => e.player.id === player.id)) {
      if (entries.length >= MAX_ENTRIES_PER_BOARD) throw new RangeError('Classement plein');
      entries.push({ player, timeMs: r.timeMs, moves: r.moves, solved: r.solved === true });
    } else {
      // Mise à jour du pseudonyme affiché si l'utilisateur l'a changé.
      for (const e of entries) if (e.player.id === player.id) e.player = player;
    }
    writeJson(this.store, key, entries);
    if (r.solved) this.updateBest(r.date);
  }

  async getLeaderboard(gameId: string, date: string): Promise<Entry[]> {
    if (!isGameId(gameId) || !isDay(date)) return [];
    return rankEntries(parseList(readJson(this.store, resultsKey(gameId, date)), parseEntry, MAX_ENTRIES_PER_BOARD));
  }

  async getStreaks(): Promise<Streaks> {
    const current = getStreak(dayKey(this.now()), this.store);
    this.updateBest(dayKey(this.now()));
    return { current, best: Math.max(current, this.readBest()) };
  }

  async shareResult(text: string): Promise<void> {
    const clean = cleanText(typeof text === 'string' ? text : '', MAX_TEXT);
    if (!clean) throw new RangeError('Texte vide');
    const feed = await this.listFeed();
    feed.unshift({ at: this.now().toISOString(), player: ensurePlayer(this.store), text: clean });
    writeJson(this.store, FEED_KEY, feed.slice(0, MAX_FEED));
  }

  async listFeed(): Promise<FeedItem[]> {
    return parseList(readJson(this.store, FEED_KEY), parseFeed, MAX_FEED);
  }

  async sendChallenge(c: ChallengeInput): Promise<Challenge> {
    const from = parsePlayer(c.from);
    const target = parseScore(c.target);
    if (!from || !target || !isGameId(c.gameId) || !isDay(c.date)) throw new RangeError('Défi invalide');
    const input: ChallengeInput = { gameId: c.gameId, date: c.date, from, target };
    const toName = c.toName === undefined ? null : sanitizeName(c.toName);
    if (toName) input.toName = toName;
    return this.saveChallenge(input);
  }

  /** Enregistre un défi reçu (par lien) ; identique à un défi envoyé du même contenu. */
  async receiveChallenge(c: ChallengeInput): Promise<Challenge> {
    return this.sendChallenge(c);
  }

  private readAll(): Challenge[] {
    return parseList(readJson(this.store, CHALLENGES_KEY), parseChallenge, MAX_CHALLENGES);
  }

  /** Pagination en mémoire, même contrat que le serveur : (createdAt, id) décroissants, curseur opaque. */
  async listChallenges(page: ChallengePageRequest = {}): Promise<ChallengePage> {
    const limit = page.limit ?? CHALLENGE_PAGE_DEFAULT;
    if (!Number.isInteger(limit) || limit < 1 || limit > CHALLENGE_PAGE_MAX) throw new RangeError('Limite invalide');
    const sorted = this.readAll().sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1));
    let start = 0;
    if (page.cursor !== undefined) {
      const after = decodePageCursor(page.cursor);
      if (!after) throw new RangeError('Curseur invalide');
      start = sorted.findIndex((c) => c.createdAt < after.createdAt || (c.createdAt === after.createdAt && c.id < after.id));
      if (start < 0) start = sorted.length;
    }
    const items = sorted.slice(start, start + limit);
    const last = items[items.length - 1];
    const more = start + limit < sorted.length;
    return { items, nextCursor: more && last ? encodePageCursor(last) : null };
  }

  startChallenge(): Promise<void> {
    return Promise.resolve();
  }

  async respondChallenge(id: string, result: ChallengeResponse): Promise<Challenge> {
    // Mode local : rien à vérifier, l'état final (`solution`) ne sert qu'au serveur.
    const response = parseResponse({ timeMs: result.timeMs, moves: result.moves, solved: result.solved });
    if (!response) throw new RangeError('Résultat invalide');
    const all = this.readAll();
    const found = all.find((x) => x.id === id);
    if (!found) throw new RangeError('Défi introuvable');
    found.response = response;
    found.status = response.solved ? judge(response, found.target) : 'lost';
    writeJson(this.store, CHALLENGES_KEY, all);
    return found;
  }

  private async saveChallenge(input: ChallengeInput): Promise<Challenge> {
    const id = `c${cyrb53(encodeChallenge(input)).toString(36)}`;
    const all = this.readAll();
    const existing = all.find((x) => x.id === id);
    if (existing) return existing;
    const challenge: Challenge = { ...input, id, createdAt: this.now().toISOString(), status: 'pending' };
    all.unshift(challenge);
    writeJson(this.store, CHALLENGES_KEY, all.slice(0, MAX_CHALLENGES));
    return challenge;
  }

  private readBest(): number {
    const v = readJson(this.store, BEST_KEY);
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 100_000 ? v : 0;
  }

  /** Meilleure série : maximum de la série en cours (au jour donné ou la veille) et de l'ancien record. */
  private updateBest(day: string): void {
    const current = getStreak(day, this.store);
    if (current > this.readBest()) writeJson(this.store, BEST_KEY, current);
  }
}
