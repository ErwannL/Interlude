/** Validateurs stricts partagés (entrées utilisateur, liens, données stockées). */

import type { Player, Score } from './backend';

export const MAX_NAME = 24;
export const MAX_TIME_MS = 24 * 3_600_000;
export const MAX_MOVES = 100_000;
export const MAX_TEXT = 280;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const GAME_RE = /^[a-z][a-z0-9-]{0,31}$/;
export const MAX_ID = 128;
/** Caractères de contrôle, de format et séparateurs de ligne/paragraphe, ainsi que les non-assignés et surrogates isolés. */
const FORBIDDEN_ID_CHARS = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u;

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Vrai si les clés de `v` sont toutes dans `allowed`. */
export function onlyKeys(v: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(v).every((k) => allowed.includes(k));
}

/** Nettoie un texte libre : retire les caractères de contrôle/format, compresse les espaces, borne la taille. */
export function cleanText(s: string, max: number): string {
  return s
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/** Pseudonyme valide (1 à 24 caractères) ou null. */
export function sanitizeName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = cleanText(v, MAX_NAME);
  return s.length > 0 ? s : null;
}

export function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !DAY_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function isGameId(v: unknown): v is string {
  return typeof v === 'string' && GAME_RE.test(v);
}

export function isId(v: unknown): v is string {
  if (typeof v !== 'string' || v.length < 1 || v.length > MAX_ID) return false;
  return !FORBIDDEN_ID_CHARS.test(v);
}

export function isTimeMs(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_TIME_MS;
}

export function isMoves(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_MOVES;
}

export function parsePlayer(v: unknown): Player | null {
  if (!isRecord(v) || !onlyKeys(v, ['id', 'displayName'])) return null;
  const name = sanitizeName(v['displayName']);
  const id = v['id'];
  if (name === null || !isId(id)) return null;
  return { id, displayName: name };
}

export function parseScore(v: unknown): Score | null {
  if (!isRecord(v) || !onlyKeys(v, ['timeMs', 'moves'])) return null;
  const { timeMs, moves } = v;
  return isTimeMs(timeMs) && isMoves(moves) ? { timeMs, moves } : null;
}

export function newId(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
