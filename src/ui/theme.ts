/** Thème : sombre par défaut ; le clair suit prefers-color-scheme: light, ou le choix du joueur (persisté, prioritaire). */

import { type KeyValueStore, defaultStore } from '../core/storage';

export const THEME_KEY = 'interlude:v1:theme';

export type Theme = 'dark' | 'light';

/** Choix explicite du joueur, ou null s'il suit les préférences du système. */
export function loadTheme(store: KeyValueStore = defaultStore()): Theme | null {
  try {
    const v = store.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

export function saveTheme(theme: Theme, store: KeyValueStore = defaultStore()): void {
  try {
    store.setItem(THEME_KEY, theme);
  } catch {
    /* stockage indisponible : choix non persisté */
  }
}

/** Thème effectivement affiché : choix explicite, sinon préférence du système, sinon sombre. */
export function effectiveTheme(store: KeyValueStore = defaultStore(), systemPrefersLight = false): Theme {
  return loadTheme(store) ?? (systemPrefersLight ? 'light' : 'dark');
}

/** Pose `data-theme` sur <html> quand le joueur a choisi ; sinon laisse la feuille de style suivre le système. */
export function applyTheme(store: KeyValueStore = defaultStore(), doc: Document = document): void {
  const chosen = loadTheme(store);
  if (chosen) doc.documentElement.dataset.theme = chosen;
  else delete doc.documentElement.dataset.theme;
}
