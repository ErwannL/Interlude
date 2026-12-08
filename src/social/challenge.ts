/** Lien de défi sans serveur : `#/defi/<base64url(JSON)>`, analysé strictement. */

import type { ChallengeInput } from './backend';
import {
  cleanText,
  isDay,
  isGameId,
  isMoves,
  isRecord,
  isTimeMs,
  MAX_NAME,
  onlyKeys,
  parsePlayer,
} from './validate';

/** Taille maximale du code (caractères) acceptée avant tout décodage. */
export const MAX_CODE_LENGTH = 1024;
export const CHALLENGE_PREFIX = '#/defi/';

interface Wire {
  v: 1;
  g: string;
  d: string;
  t: number;
  m: number;
  f: { id: string; n: string };
  to?: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(code) || code.length % 4 === 1) return null;
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function encodeChallenge(c: ChallengeInput): string {
  const wire: Wire = {
    v: 1,
    g: c.gameId,
    d: c.date,
    t: c.target.timeMs,
    m: c.target.moves,
    f: { id: c.from.id, n: c.from.displayName },
  };
  if (c.toName) wire.to = c.toName;
  return toBase64Url(new TextEncoder().encode(JSON.stringify(wire)));
}

/** Décode un code de défi ; null pour toute entrée invalide, trop grande ou non conforme. */
export function decodeChallenge(code: unknown): ChallengeInput | null {
  if (typeof code !== 'string' || code.length === 0 || code.length > MAX_CODE_LENGTH) return null;
  const bytes = fromBase64Url(code);
  if (!bytes) return null;
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  if (!isRecord(json) || !onlyKeys(json, ['v', 'g', 'd', 't', 'm', 'f', 'to'])) return null;
  if (json['v'] !== 1) return null;
  const { g, d, t, m, f, to } = json;
  if (!isGameId(g) || !isDay(d) || !isTimeMs(t) || !isMoves(m)) return null;
  if (!isRecord(f) || !onlyKeys(f, ['id', 'n'])) return null;
  const from = parsePlayer({ id: f['id'], displayName: f['n'] });
  if (!from) return null;
  let toName: string | undefined;
  if (to !== undefined) {
    if (typeof to !== 'string') return null;
    const cleaned = cleanText(to, MAX_NAME);
    if (cleaned) toName = cleaned;
  }
  const out: ChallengeInput = { gameId: g, date: d, from, target: { timeMs: t, moves: m } };
  if (toName) out.toName = toName;
  return out;
}

export function challengeLink(c: ChallengeInput, base: string): string {
  return `${base}${CHALLENGE_PREFIX}${encodeChallenge(c)}`;
}

/** Extrait le code d'un hash `#/defi/<code>` ; null sinon. */
export function codeFromHash(hash: string): string | null {
  return hash.startsWith(CHALLENGE_PREFIX) ? hash.slice(CHALLENGE_PREFIX.length) : null;
}
