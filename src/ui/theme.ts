/** Thème : sombre par défaut pour tout le monde (quelle que soit la préférence du système) ; le clair n'existe que par choix explicite du joueur. */

import { type KeyValueStore, defaultStore } from '../core/storage';

export const THEME_KEY = 'interlude:v1:theme';

export type Theme = 'dark' | 'light';

/** Choix explicite du joueur, ou null (= sombre). */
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

/** Thème affiché : le choix du joueur, sinon sombre. */
export function effectiveTheme(store: KeyValueStore = defaultStore()): Theme {
  return loadTheme(store) ?? 'dark';
}

/** Pose `data-theme="light"` sur <html> si le joueur a choisi le clair ; sinon le sombre de la feuille de style s'applique. */
export function applyTheme(store: KeyValueStore = defaultStore(), doc: Document = document): void {
  if (effectiveTheme(store) === 'light') doc.documentElement.dataset.theme = 'light';
  else delete doc.documentElement.dataset.theme;
}
