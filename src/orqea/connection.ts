/**
 * État de connexion Orqea côté navigateur : qui est connecté. Sans connexion (null), aucun jeu n'est accessible.
 * Aucun jeton ici : en mode « token », le navigateur ne garde jamais le jeton Orqea
 * (la session serveur est portée par un cookie HttpOnly).
 */

export type ConnectionKind = 'server';

export interface Connection {
  readonly kind: ConnectionKind;
  readonly user: { readonly id: string; readonly displayName: string };
  readonly team: { readonly id: string; readonly name: string };
  /** Notice d'information : tant que `accepted` est faux, le serveur refuse les routes de jeu (403 `consent_required`). */
  readonly consent: { readonly version: number; readonly accepted: boolean };
}

let current: Connection | null = null;
const listeners = new Set<(c: Connection | null) => void>();

export function getConnection(): Connection | null {
  return current;
}

/** Vrai si une session serveur Interlude est active (résultats et classement côté serveur). */
export function hasServerSession(): boolean {
  return current?.kind === 'server';
}

export function setConnection(next: Connection | null): void {
  current = next;
  for (const l of listeners) l(current);
}

export function onConnectionChange(listener: (c: Connection | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
