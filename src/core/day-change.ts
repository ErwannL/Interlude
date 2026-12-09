/** Changement de jour UTC pendant qu'un onglet reste ouvert : détection et heure de la prochaine bascule. */

import { localeOf, t } from '../i18n';
import { dayKey } from './seed';

/** Message affiché quand le puzzle chargé n'est plus celui du jour. */
export const dayChangedMessage = (): string => t('day.changed');

/** Vrai si le puzzle chargé (jour UTC `loadedDay`) n'est plus celui du jour UTC courant. */
export function isStaleDay(loadedDay: string, now: Date = new Date()): boolean {
  return loadedDay !== dayKey(now);
}

/** Vrai pour le refus serveur « départ non enregistré » (HTTP 422, code `no_start`). */
export function isNoStartError(e: unknown): boolean {
  if (typeof e !== 'object' || e === null) return false;
  const err = e as { status?: unknown; code?: unknown };
  return err.status === 422 && err.code === 'no_start';
}

/** Prochain minuit UTC strictement après `now`. */
export function nextUtcMidnight(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/** « Prochain puzzle à 01:00 (heure locale) » : minuit UTC exprimé dans le fuseau du navigateur (ou `timeZone`). */
export function formatNextSwitch(now: Date = new Date(), locale: string = localeOf(), timeZone?: string): string {
  const time = nextUtcMidnight(now).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(timeZone ? { timeZone } : {}),
  });
  return t('result.nextSwitch', { time });
}
