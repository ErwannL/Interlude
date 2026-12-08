/** Détecte qu'un autre onglet a terminé (résolu ou raté) la partie du jour en cours dans cet onglet. */

import { type KeyValueStore, type Progress, loadProgress } from './storage';
import { type StorageChange, watchStorage } from './sync';

/**
 * Surveille le stockage ; dès que la progression de `gameId`/`day` est terminale, appelle `onFinished`
 * une seule fois avec l'issue enregistrée, puis cesse d'écouter. Renvoie la fonction d'arrêt.
 */
export function watchGameFinished(
  gameId: string,
  day: string,
  store: KeyValueStore,
  onFinished: (outcome: Progress) => void,
  watch: (onChange: (c: StorageChange) => void) => () => void = watchStorage,
): () => void {
  let done = false;
  let stopFn: () => void = () => undefined;
  stopFn = watch(() => {
    if (done) return;
    const p = loadProgress(gameId, day, store);
    if (p && (p.solved || p.failed === true)) {
      done = true;
      stopFn();
      onFinished(p);
    }
  });
  return () => {
    done = true;
    stopFn();
  };
}
