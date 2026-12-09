/** Habillage « programme de concert » : numéros de mouvements en chiffres romains et genre de chaque jeu. */

import { t, tDynamic } from '../i18n';

const ROMAN: readonly (readonly [number, string])[] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

/** Chiffres romains de 1 à 39 ; au-delà (ou hors plage), le nombre en chiffres arabes. */
export function roman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 39) return String(n);
  let rest = n;
  let out = '';
  for (const [value, symbol] of ROMAN) {
    while (rest >= value) {
      out += symbol;
      rest -= value;
    }
  }
  return out;
}

/** Genre affiché en petites capitales sous le nom du jeu (texte traduit : `genre.<jeu>`). */
export function genreOf(gameId: string): string {
  return tDynamic(`genre.${gameId}`, t('genre.default'));
}
