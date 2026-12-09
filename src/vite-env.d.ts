/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** URL d'Orqea (lien de la page « Interlude s'ouvre depuis Orqea »). */
  readonly VITE_ORQEA_APP_URL?: string;
  readonly VITE_ORQEA_ORIGINS?: string;
  /** `token` (défaut) ou `iframe` (pont postMessage historique). */
  readonly VITE_ORQEA_MODE?: string;
  /** Intervalle d'interrogation de /api/agents en ms (défaut 10000). */
  readonly VITE_AGENTS_POLL_MS?: string;
}
