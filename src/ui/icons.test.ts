import { describe, expect, it } from 'vitest';
import { games } from '../games';
import { hasIcon } from './icons';

describe('icônes', () => {
  it('existent pour chaque jeu enregistré', () => {
    for (const g of games) expect(hasIcon(g.id), g.id).toBe(true);
  });
});
