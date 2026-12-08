/** Stockage clé/valeur énumérable, nécessaire à l'export et à l'effacement des données. */

import type { KeyValueStore } from '../core/storage';

export interface FullStore extends KeyValueStore {
  removeItem(key: string): void;
  keys(): string[];
}

export const NAMESPACE = 'interlude:v1:';

export function createFullMemoryStore(): FullStore {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    keys: () => [...map.keys()],
  };
}

let fallback: FullStore | null = null;

/** localStorage si utilisable, sinon mémoire (partagée pour la session). */
export function defaultFullStore(): FullStore {
  try {
    const ls = globalThis.localStorage;
    const probe = `${NAMESPACE}probe`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return {
      getItem: (k) => ls.getItem(k),
      setItem: (k, v) => ls.setItem(k, v),
      removeItem: (k) => ls.removeItem(k),
      keys: () => Array.from({ length: ls.length }, (_, i) => ls.key(i)).filter((k): k is string => k !== null),
    };
  } catch {
    fallback ??= createFullMemoryStore();
    return fallback;
  }
}
