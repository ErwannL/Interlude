import { describe, expect, it } from 'vitest';
import {
  createMemoryStore,
  getStreak,
  isRelaxedPreferred,
  loadMode,
  saveMode,
  setRelaxedPreferred,
  loadProgress,
  mergeProgress,
  MAX_SOLVED_DAYS,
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

describe('fusion multi-onglets', () => {
  const run = { solved: false, timeMs: 10, moves: 1, state: 'x' };
  it('une progression en cours n’écrase jamais une résolue ou ratée', () => {
    const s = createMemoryStore();
    saveProgress('g', 'd', { solved: true, timeMs: 500, moves: 4 }, s);
    saveProgress('g', 'd', run, s);
    expect(loadProgress('g', 'd', s)).toEqual({ solved: true, timeMs: 500, moves: 4 });
    saveProgress('h', 'd', { solved: false, failed: true, timeMs: 9, moves: 2 }, s);
    saveProgress('h', 'd', run, s);
    expect(loadProgress('h', 'd', s)?.failed).toBe(true);
  });
  it('terminal l’emporte sur en cours ; résolu sur raté ; deux résolus : meilleur temps', () => {
    const failed = { solved: false, failed: true, timeMs: 1, moves: 1 };
    expect(mergeProgress(run, { solved: true, timeMs: 5, moves: 1 }).solved).toBe(true);
    expect(mergeProgress(failed, { solved: true, timeMs: 5, moves: 1 }).solved).toBe(true);
    expect(mergeProgress({ solved: true, timeMs: 5, moves: 1 }, failed).solved).toBe(true);
    expect(mergeProgress({ solved: true, timeMs: 900, moves: 1 }, { solved: true, timeMs: 400, moves: 2 }).timeMs).toBe(400);
    expect(mergeProgress({ solved: true, timeMs: 400, moves: 2 }, { solved: true, timeMs: 900, moves: 1 }).timeMs).toBe(400);
    expect(mergeProgress(null, run)).toBe(run);
    expect(mergeProgress(run, { ...run, moves: 7 }).moves).toBe(7);
  });
  it('ignore un enregistrement existant corrompu', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:progress:g:d', '{oops');
    expect(saveProgress('g', 'd', run, s)).toBe(true);
    expect(loadProgress('g', 'd', s)?.moves).toBe(1);
  });
});

describe('streak récupérable', () => {
  it('idempotent', () => {
    const s = createMemoryStore();
    recordSolvedDay('2026-12-07', s);
    expect(s.getItem('interlude:v1:solved-days')).toBe('["2026-12-07"]');
    expect(recordSolvedDay('2026-12-08', s)).toBe(2);
    expect(recordSolvedDay('2026-12-08', s)).toBe(2);
    expect(JSON.parse(s.getItem('interlude:v1:solved-days')!)).toEqual(['2026-12-07', '2026-12-08']);
  });
  it('se rattrape si le résumé de série est perdu ou obsolète', () => {
    const s = createMemoryStore();
    recordSolvedDay('2026-12-06', s);
    recordSolvedDay('2026-12-07', s);
    s.setItem('interlude:v1:streak', '{"last":"2026-12-06","count":1}');
    expect(getStreak('2026-12-08', s)).toBe(2);
    expect(recordSolvedDay('2026-12-08', s)).toBe(3);
  });
  it('JSON corrompu : réinitialise proprement', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:solved-days', '{{{');
    s.setItem('interlude:v1:streak', 'nope');
    expect(getStreak('2026-12-08', s)).toBe(0);
    expect(recordSolvedDay('2026-12-08', s)).toBe(1);
    expect(getStreak('2026-12-08', s)).toBe(1);
  });
  it('filtre les entrées invalides et accepte un jour passé sans régresser', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:solved-days', JSON.stringify(['2026-12-08', 'x', 3, null, '2026-12-08', '2026-12-07']));
    expect(getStreak('2026-12-08', s)).toBe(2);
    expect(recordSolvedDay('2026-12-01', s)).toBe(2);
  });
  it('migre l’ancien format { last, count }', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:streak', '{"last":"2026-12-07","count":3}');
    expect(getStreak('2026-12-08', s)).toBe(3);
    expect(recordSolvedDay('2026-12-08', s)).toBe(4);
  });
  it('conserve au plus 400 jours', () => {
    const s = createMemoryStore();
    let d = '2025-01-01';
    for (let i = 0; i < MAX_SOLVED_DAYS + 20; i++) {
      recordSolvedDay(d, s);
      d = new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    }
    const days = JSON.parse(s.getItem('interlude:v1:solved-days')!) as string[];
    expect(days).toHaveLength(MAX_SOLVED_DAYS);
    expect(days.at(-1)).toBe(previousDay(d));
  });
});

describe('mode détendu', () => {
  it('préférence désactivée par défaut, persistée', () => {
    const s = createMemoryStore();
    expect(isRelaxedPreferred(s)).toBe(false);
    setRelaxedPreferred(true, s);
    expect(isRelaxedPreferred(s)).toBe(true);
    setRelaxedPreferred(false, s);
    expect(isRelaxedPreferred(s)).toBe(false);
  });

  it('le mode d’une partie est verrouillé au premier enregistrement', () => {
    const s = createMemoryStore();
    expect(loadMode('sprint', '2026-12-09', s)).toBeNull();
    saveMode('sprint', '2026-12-09', 'relaxed', s);
    saveMode('sprint', '2026-12-09', 'normal', s);
    expect(loadMode('sprint', '2026-12-09', s)).toBe('relaxed');
    expect(loadMode('sprint', '2026-12-10', s)).toBeNull();
    expect(loadMode('cadence', '2026-12-09', s)).toBeNull();
  });

  it('valeur illisible ou stockage indisponible : repli sûr', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:mode:sprint:2026-12-09', 'turbo');
    expect(loadMode('sprint', '2026-12-09', s)).toBeNull();
    expect(isRelaxedPreferred(broken)).toBe(false);
    expect(loadMode('sprint', '2026-12-09', broken)).toBeNull();
    expect(() => setRelaxedPreferred(true, broken)).not.toThrow();
    expect(() => saveMode('sprint', '2026-12-09', 'relaxed', broken)).not.toThrow();
  });
});
