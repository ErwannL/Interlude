/** RGPD en local : export JSON et effacement de toutes les clés `interlude:v1:*`. */

import { NAMESPACE, type FullStore } from './store';

export interface DataExport {
  app: 'interlude';
  version: 1;
  exportedAt: string;
  data: Record<string, unknown>;
}

function ownKeys(store: FullStore): string[] {
  return store.keys().filter((k) => k.startsWith(NAMESPACE)).sort();
}

export function exportData(store: FullStore, now: Date = new Date()): DataExport {
  const data: Record<string, unknown> = {};
  for (const key of ownKeys(store)) {
    const raw = store.getItem(key);
    if (raw === null) continue;
    try {
      data[key] = JSON.parse(raw) as unknown;
    } catch {
      data[key] = raw;
    }
  }
  return { app: 'interlude', version: 1, exportedAt: now.toISOString(), data };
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
