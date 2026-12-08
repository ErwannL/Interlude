/** Synchronisation multi-onglets : réagit aux écritures `interlude:v1:*` faites par un autre onglet. */

import { STORAGE_PREFIX } from './storage';

export interface StorageChange {
  /** Clé modifiée ; `null` si le stockage a été vidé. */
  key: string | null;
}

interface StorageTarget {
  addEventListener(type: 'storage', listener: (e: StorageEvent) => void): void;
  removeEventListener(type: 'storage', listener: (e: StorageEvent) => void): void;
}

/** Appelle `onChange` pour chaque modification externe d'une clé Interlude. Renvoie la fonction d'arrêt. */
export function watchStorage(
  onChange: (change: StorageChange) => void,
  target: StorageTarget = window,
): () => void {
  const listener = (e: StorageEvent): void => {
    if (e.key === null || e.key.startsWith(STORAGE_PREFIX)) onChange({ key: e.key });
  };
  target.addEventListener('storage', listener);
  return () => target.removeEventListener('storage', listener);
}
