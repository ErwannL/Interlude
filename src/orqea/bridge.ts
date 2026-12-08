/** Pont postMessage avec Orqea : origines strictement filtrées, jamais de '*'. */
import {
  type AgentProgressMessage,
  type TaskDoneMessage,
  parseInbound,
  readyPayload,
} from './protocol';
import { getSession, setSession } from './session';

/** Origines autorisées (VITE_ORQEA_ORIGINS, séparées par des virgules). Joker et valeurs invalides ignorés. */
export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  const out = new Set<string>();
  for (const part of raw.split(',')) {
    const value = part.trim();
    if (!value || value === '*') continue;
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' || url.protocol === 'http:') out.add(url.origin);
    } catch {
      /* entrée ignorée */
    }
  }
  return [...out];
}

export function isAllowedOrigin(origin: string, allowed: readonly string[]): boolean {
  return allowed.includes(origin);
}

export interface BridgeEvents {
  onProgress(msg: AgentProgressMessage): void;
  onTaskDone(msg: TaskDoneMessage): void;
}

/** Cible d'envoi, réduite à ce qu'on utilise (testable sans DOM). */
export interface ParentLike {
  postMessage(message: unknown, targetOrigin: string): void;
}

export interface BridgeOptions {
  allowedOrigins: readonly string[];
  /** Fenêtre parente ; `null` hors iframe (mode invité, le pont ne fait rien). */
  parent: ParentLike | null;
  /** Fenêtre qui reçoit les événements `message`. */
  target: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  events: BridgeEvents;
  now?: () => number;
}

/** Démarre l'écoute et annonce `interlude:ready`. Renvoie la fonction d'arrêt. */
export function startBridge(opts: BridgeOptions): () => void {
  const { allowedOrigins, parent, target, events } = opts;
  const now = opts.now ?? Date.now;
  if (!parent || allowedOrigins.length === 0) return () => undefined;

  const handler = (ev: Event): void => {
    const e = ev as MessageEvent;
    if (!isAllowedOrigin(e.origin, allowedOrigins)) return;
    // Seul le parent direct est écouté.
    if (e.source !== (parent as unknown)) return;
    const msg = parseInbound(e.data);
    if (!msg) return;
    if (msg.type === 'orqea:auth') {
      setSession(msg, now());
      return;
    }
    // Sans session valide (invité ou jeton expiré), progression et notifications sont ignorées.
    if (!getSession(now())) return;
    if (msg.type === 'orqea:agent-progress') events.onProgress(msg);
    else events.onTaskDone(msg);
  };
  target.addEventListener('message', handler);
  // targetOrigin explicite : le navigateur ne livre qu'à l'origine correspondante.
  for (const origin of allowedOrigins) parent.postMessage(readyPayload(), origin);
  return () => target.removeEventListener('message', handler);
}

/** Fenêtre parente si on est dans une iframe, sinon null. */
export function getParentWindow(win: Window = window): Window | null {
  try {
    return win.parent !== win ? win.parent : null;
  } catch {
    return null;
  }
}
