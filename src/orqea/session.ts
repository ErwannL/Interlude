/**
 * Session Orqea : jeton à courte durée de vie, conservé en mémoire uniquement
 * (variable de module). Jamais écrit dans localStorage, ni dans l'URL.
 */
import type { AuthMessage } from './protocol';

export interface OrqeaSession {
  readonly token: string;
  readonly expiresAt: number;
  readonly user: AuthMessage['user'];
  readonly team: AuthMessage['team'];
}

const MAX_TIMEOUT = 2 ** 31 - 1;

let current: OrqeaSession | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(session: OrqeaSession | null) => void>();

function emit(): void {
  for (const l of listeners) l(current);
}

export function clearSession(): void {
  clearTimeout(expiryTimer);
  expiryTimer = undefined;
  const had = current !== null;
  current = null;
  if (had) emit();
}

function arm(): void {
  if (!current) return;
  const ms = Math.min(Math.max(current.expiresAt - Date.now(), 0), MAX_TIMEOUT);
  expiryTimer = setTimeout(() => {
    if (current && Date.now() >= current.expiresAt) clearSession();
    else arm();
  }, ms);
}

/** Installe la session ; refuse (false) un jeton déjà expiré. Expire automatiquement à `expiresAt`. */
export function setSession(msg: AuthMessage, now: number = Date.now()): boolean {
  clearTimeout(expiryTimer);
  if (msg.expiresAt <= now) {
    clearSession();
    return false;
  }
  current = { token: msg.token, expiresAt: msg.expiresAt, user: msg.user, team: msg.team };
  arm();
  emit();
  return true;
}

/** Session courante, ou null (mode invité) si absente ou expirée. */
export function getSession(now: number = Date.now()): OrqeaSession | null {
  if (current && now >= current.expiresAt) {
    clearSession();
    return null;
  }
  return current;
}

export function isAuthenticated(now: number = Date.now()): boolean {
  return getSession(now) !== null;
}

export function onSessionChange(listener: (session: OrqeaSession | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
