/** Effacement de toutes les clés locales `interlude:v1:*` (sortie de session) et téléchargement JSON de l'export serveur. */

import { NAMESPACE, type FullStore } from './store';

function ownKeys(store: FullStore): string[] {
  return store.keys().filter((k) => k.startsWith(NAMESPACE)).sort();
}

/** Supprime toutes les données Interlude ; renvoie le nombre de clés effacées. */
export function eraseData(store: FullStore): number {
  const keys = ownKeys(store);
  for (const key of keys) store.removeItem(key);
  return keys.length;
}

/** Déclenche le téléchargement d'un fichier JSON (navigateur uniquement). */
export function downloadJson(payload: unknown, filename: string, doc: Document = document): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = filename;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
