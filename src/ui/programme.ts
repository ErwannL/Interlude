/** Habillage « programme de concert » : numéros de mouvements en chiffres romains et genre de chaque jeu. */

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

/** Genre affiché en petites capitales sous le nom du jeu. */
const GENRES: Readonly<Record<string, string>> = {
  pausa: 'Placement',
  respire: 'Chemin',
  entracte: 'Binaire',
  sidequest: 'Mots cachés',
  sprint: 'Tri rapide',
  relais: 'Mots en chaîne',
  focus: 'Mémoire',
  cadence: 'Rythme',
  passerelles: 'Réseau',
  esquisse: 'Image cachée',
};

export function genreOf(gameId: string): string {
  return GENRES[gameId] ?? 'Divertissement';
}
