import { describe, expect, it } from 'vitest';
import {
  createMemoryStore,
  getStreak,
  loadProgress,
  previousDay,
  recordSolvedDay,
  saveProgress,
  type KeyValueStore,
} from './storage';

const broken: KeyValueStore = {
  getItem: () => {
    throw new Error('indisponible');
  },
  setItem: () => {
    throw new Error('quota');
  },
};

describe('progression', () => {
  it('sauvegarde et recharge par jeu et par jour', () => {
    const s = createMemoryStore();
    const p = { solved: true, timeMs: 1234, moves: 7 };
    expect(saveProgress('pausa', '2026-12-08', p, s)).toBe(true);
    expect(loadProgress('pausa', '2026-12-08', s)).toEqual(p);
    expect(loadProgress('pausa', '2026-12-09', s)).toBeNull();
    expect(loadProgress('respire', '2026-12-08', s)).toBeNull();
  });
  it('conserve l’état de reprise', () => {
    const s = createMemoryStore();
    saveProgress('g', 'd', { solved: false, timeMs: 1, moves: 0, state: { a: [1] } }, s);
    expect(loadProgress('g', 'd', s)?.state).toEqual({ a: [1] });
  });
  it.each([
    ['JSON invalide', '{oups'],
    ['type incorrect', '"texte"'],
    ['champ manquant', '{"solved":true}'],
    ['temps négatif', '{"solved":true,"timeMs":-1,"moves":1}'],
    ['coups non entiers', '{"solved":true,"timeMs":1,"moves":1.5}'],
  ])('ignore une donnée corrompue (%s)', (_n, raw) => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:progress:g:d', raw);
    expect(loadProgress('g', 'd', s)).toBeNull();
  });
  it('tolère un stockage indisponible', () => {
    expect(loadProgress('g', 'd', broken)).toBeNull();
    expect(saveProgress('g', 'd', { solved: false, timeMs: 0, moves: 0 }, broken)).toBe(false);
    expect(getStreak('2026-12-08', broken)).toBe(0);
    expect(() => recordSolvedDay('2026-12-08', broken)).not.toThrow();
  });
});

describe('streak', () => {
  it('previousDay gère les changements de mois et d’année', () => {
    expect(previousDay('2026-12-08')).toBe('2026-12-07');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
    expect(previousDay('2028-03-01')).toBe('2028-02-29');
  });
  it('s’incrémente sur des jours consécutifs', () => {
    const s = createMemoryStore();
    expect(recordSolvedDay('2026-12-06', s)).toBe(1);
    expect(recordSolvedDay('2026-12-07', s)).toBe(2);
    expect(recordSolvedDay('2026-12-08', s)).toBe(3);
    expect(getStreak('2026-12-08', s)).toBe(3);
  });
  it('ne compte pas deux fois le même jour', () => {
    const s = createMemoryStore();
    recordSolvedDay('2026-12-08', s);
    expect(recordSolvedDay('2026-12-08', s)).toBe(1);
  });
  it('repart de 1 après un jour manqué', () => {
    const s = createMemoryStore();
    recordSolvedDay('2026-12-05', s);
    recordSolvedDay('2026-12-06', s);
    expect(recordSolvedDay('2026-12-08', s)).toBe(1);
  });
  it('getStreak : valide aujourd’hui ou hier, sinon 0', () => {
    const s = createMemoryStore();
    recordSolvedDay('2026-12-06', s);
    recordSolvedDay('2026-12-07', s);
    expect(getStreak('2026-12-08', s)).toBe(2);
    expect(getStreak('2026-12-09', s)).toBe(0);
  });
  it('ignore une série corrompue', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:streak', '{"last":"hier","count":3}');
    expect(getStreak('2026-12-08', s)).toBe(0);
    expect(recordSolvedDay('2026-12-08', s)).toBe(1);
  });
});
