/** Mode d'intégration Orqea, fixé au build (VITE_ORQEA_MODE) : `token` (défaut) ou `iframe` (pont postMessage historique). */

export type OrqeaMode = 'token' | 'iframe';

export function parseMode(raw: string | undefined): OrqeaMode {
  return raw?.trim() === 'iframe' ? 'iframe' : 'token';
}

/** Intervalle d'interrogation de /api/agents (ms) : VITE_AGENTS_POLL_MS, borné entre 500 ms et 5 min, défaut 10 s. */
export function parsePollMs(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 500 && n <= 300_000 ? Math.round(n) : 10_000;
}
