/**
 * Départ du puzzle côté serveur : appelé à l'ouverture d'un jeu en mode connecté, il fixe l'instant à partir duquel
 * le serveur mesure le temps du classement. Le résultat attend que ce départ soit enregistré.
 */
import { dayKey } from '../core/seed';
import { api } from './api';
import { hasServerSession } from './connection';

const pending = new Map<string, Promise<void>>();

const keyOf = (gameId: string): string => `${gameId}:${dayKey()}`;

/** Demande l'enregistrement du départ (une seule fois par jeu et par jour) ; sans session serveur, ne fait rien. */
export function beginPuzzle(gameId: string): void {
  if (!hasServerSession()) return;
  const key = keyOf(gameId);
  if (pending.has(key)) return;
  const request = api.startPuzzle(gameId).then(
    () => undefined,
    () => {
      // Échec (réseau, session perdue) : on pourra réessayer à la prochaine ouverture.
      pending.delete(key);
    },
  );
  pending.set(key, request);
}

/** Résolu quand le départ en cours est terminé (succès ou échec) ; immédiat si aucun départ n'est en cours. */
export function awaitPuzzleStart(gameId: string): Promise<void> {
  return pending.get(keyOf(gameId)) ?? Promise.resolve();
}
