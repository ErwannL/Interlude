import { describe, expect, it } from 'vitest';
import { games } from '../games';
import { genreOf, roman } from './programme';

describe('programme', () => {
  it('numérote en chiffres romains', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 19, 24, 39].map(roman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XIV', 'XIX', 'XXIV', 'XXXIX']);
  });
  it('retombe sur les chiffres arabes hors plage', () => {
    expect(roman(0)).toBe('0');
    expect(roman(40)).toBe('40');
    expect(roman(1.5)).toBe('1.5');
  });
  it('donne un genre à chaque jeu enregistré', () => {
    for (const g of games) expect(genreOf(g.id), g.id).not.toBe('Divertissement');
    expect(genreOf('inconnu')).toBe('Divertissement');
  });
});
