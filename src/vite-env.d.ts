/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_ORQEA_ORIGINS?: string;
  /** `token` (défaut) ou `iframe` (pont postMessage historique). */
  readonly VITE_ORQEA_MODE?: string;
  /** Intervalle d'interrogation de /api/agents en ms (défaut 20000). */
  readonly VITE_AGENTS_POLL_MS?: string;
}
