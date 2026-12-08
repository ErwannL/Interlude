import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { sidequestGame } from './index';
import { score } from './logic';
import { ACCEPTED, SOLUTIONS, isAccepted, normalize } from './words';

describe('score', () => {
  it('tout bien placé', () => {
    expect(score('TABLE', 'TABLE')).toEqual(['place', 'place', 'place', 'place', 'place']);
  });

  it('tout absent', () => {
    expect(score('ABCDE', 'FGHIJ')).toEqual(['absente', 'absente', 'absente', 'absente', 'absente']);
  });

  it('lettres présentes ailleurs', () => {
    expect(score('LIVRE', 'VIRUS')).toEqual(['absente', 'place', 'ailleurs', 'ailleurs', 'absente']);
  });

  it('doublon dans l’essai, une seule occurrence dans le mot', () => {
    // deux E dans l'essai, un seul dans la cible
    expect(score('EERIE', 'ABCDE')).toEqual(['absente', 'absente', 'absente', 'absente', 'place']);
    expect(score('EEXXX', 'ABCDE')).toEqual(['ailleurs', 'absente', 'absente', 'absente', 'absente']);
  });

  it('une lettre bien placée consomme l’exemplaire avant un « ailleurs »', () => {
    // cible BALLE : le premier L de l'essai est mal placé mais les deux L existent
    expect(score('LLAMA', 'BALLE')).toEqual(['ailleurs', 'ailleurs', 'ailleurs', 'absente', 'absente']);
    // cible PAPAS, essai AAAAA : seuls les A aux positions 1 et 3 sont bien placés
    expect(score('AAAAA', 'PAPAS')).toEqual(['absente', 'place', 'absente', 'place', 'absente']);
  });

  it('doublon dans les deux mots', () => {
    expect(score('ALLEE', 'BALLE')).toEqual(['ailleurs', 'ailleurs', 'place', 'absente', 'place']);
  });

  it('priorité au bien placé sur un doublon antérieur', () => {
    expect(score('SORES', 'ROBES')).toEqual(['absente', 'place', 'ailleurs', 'place', 'place']);
    // cible ABEIL : un seul E, présent mais mal placé -> seul le premier E est signalé
    expect(score('EEXXX', 'ABEIL')).toEqual(['ailleurs', 'absente', 'absente', 'absente', 'absente']);
  });

  it('chaîne vide', () => {
    expect(score('', 'TABLE')).toEqual([]);
  });
});

describe('listes de mots', () => {
  it('solutions : sans doublon, [A-Z]{5}, environ 300', () => {
    expect(new Set(SOLUTIONS).size).toBe(SOLUTIONS.length);
    expect(SOLUTIONS.every((w) => /^[A-Z]{5}$/.test(w))).toBe(true);
    expect(SOLUTIONS.length).toBeGreaterThanOrEqual(300);
  });

  it('mots acceptés : sans doublon, [A-Z]{5}', () => {
    expect(new Set(ACCEPTED).size).toBe(ACCEPTED.length);
    expect(ACCEPTED.every((w) => /^[A-Z]{5}$/.test(w))).toBe(true);
  });

  it('les solutions sont acceptées', () => {
    expect(SOLUTIONS.every((w) => isAccepted(w))).toBe(true);
  });

  it('normalize retire accents et casse', () => {
    expect(normalize('écoLE')).toBe('ECOLE');
    expect(normalize(' cœur ')).toBe('COEUR');
    expect(normalize('él-ève!')).toBe('ELEVE');
  });
});

describe('generate / solve', () => {
  it('100 graines : mot valide, solution unique', () => {
    for (let d = 1; d <= 100; d++) {
      const day = `2026-${String(1 + Math.floor((d - 1) / 28)).padStart(2, '0')}-${String(((d - 1) % 28) + 1).padStart(2, '0')}`;
      const puzzle = sidequestGame.generate(createRng(dailySeed('sidequest', day)));
      expect(SOLUTIONS).toContain(puzzle.target);
      expect(sidequestGame.solve?.(puzzle, 2)).toBe(1);
    }
  });

  it('solve rejette un mot hors solutions', () => {
    expect(sidequestGame.solve?.({ target: 'ZZZZZ' }, 2)).toBe(0);
  });

  it('déterministe', () => {
    const a = sidequestGame.generate(createRng(dailySeed('sidequest', '2026-12-08')));
    const b = sidequestGame.generate(createRng(dailySeed('sidequest', '2026-12-08')));
    expect(a).toEqual(b);
  });
});
