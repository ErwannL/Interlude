import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { MAX_STEPS, MIN_STEPS, countShortestPaths, generate, normalize, shortestLength, solve, validateStep } from './logic';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { ACCEPTED } from './accepted';
import { BANNED } from './banned';
import { COMMON } from './common';

const DAYS = Array.from({ length: 100 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 11, 8 + i));
  return d.toISOString().slice(0, 10);
});

// Liste de référence (devDependency, tests uniquement) : jamais importée par le code du jeu.
const require = createRequire(import.meta.url);
const strip = (w: string): string => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const REFERENCE = new Set((require('an-array-of-french-words') as string[]).map(strip));
const unknownWords = (words: readonly string[]): string[] => words.filter((w) => !REFERENCE.has(w));

describe('dictionnaires', () => {
  it('ACCEPTED : [A-Z]{4}, sans doublon, présents dans la référence française', () => {
    for (const w of ACCEPTED) expect(w).toMatch(/^[A-Z]{4}$/);
    expect(new Set(ACCEPTED).size).toBe(ACCEPTED.length);
    expect(unknownWords(ACCEPTED)).toEqual([]);
  });
  it('COMMON : [A-Z]{4}, sans doublon, inclus dans ACCEPTED', () => {
    for (const w of COMMON) expect(w).toMatch(/^[A-Z]{4}$/);
    expect(new Set(COMMON).size).toBe(COMMON.length);
    expect(COMMON.length).toBeGreaterThan(600);
    const accepted = new Set(ACCEPTED);
    expect(COMMON.filter((w) => !accepted.has(w))).toEqual([]);
  });
  it('le contrôle de référence échoue sur un mot anglais', () => {
    expect(unknownWords(['WEEK', 'LIST', 'SIDE', 'CARD'])).toHaveLength(4);
  });
  it('aucun mot interdit (anglais, noms propres, vulgaires) dans ACCEPTED ni COMMON', () => {
    for (const w of ['HOME', 'GIRL', 'HAIR', 'CASH', 'ROCK', 'INCA', 'BAIS', 'BITE', 'PUTE']) expect(BANNED).toContain(w);
    const banned = new Set(BANNED);
    expect(ACCEPTED.filter((w) => banned.has(w))).toEqual([]);
    expect(COMMON.filter((w) => banned.has(w))).toEqual([]);
  });
});

describe('generate / solve', () => {
  it(`${UNIQUENESS_DAYS} graines : plus court chemin entre 4 et 6 étapes, et unique`, () => {
    for (const day of uniquenessDays) {
      const puzzle = generate(createRng(dailySeed('relais', day)));
      expect(shortestLength(puzzle.start, puzzle.end)).toBe(puzzle.optimal);
      expect(puzzle.optimal).toBeGreaterThanOrEqual(MIN_STEPS);
      expect(puzzle.optimal).toBeLessThanOrEqual(MAX_STEPS);
      expect(solve(puzzle)).toBe(1);
      expect(solve(puzzle, 5)).toBe(1);
      expect(COMMON).toContain(puzzle.start);
      expect(COMMON).toContain(puzzle.end);
    }
  });

  it('est déterministe pour une même graine', () => {
    for (const day of DAYS.slice(0, 20)) {
      const a = generate(createRng(dailySeed('relais', day)));
      const b = generate(createRng(dailySeed('relais', day)));
      expect(a).toEqual(b);
    }
  });

  it('génère en moins de 300 ms en moyenne', () => {
    generate(createRng(1)); // échauffement (construction du graphe)
    const t0 = performance.now();
    for (const day of DAYS) generate(createRng(dailySeed('relais', day)));
    expect((performance.now() - t0) / DAYS.length).toBeLessThan(300);
  });

  it('solve compte plusieurs chemins et respecte le plafond', () => {
    // Cherche une paire à chemins multiples pour vérifier le plafond.
    let found = false;
    for (const start of ACCEPTED.slice(0, 80)) {
      for (const end of ACCEPTED.slice(0, 80)) {
        const n = countShortestPaths(start, end, 10);
        if (n >= 3) {
          expect(countShortestPaths(start, end, 2)).toBe(2);
          expect(countShortestPaths(start, end, 10)).toBe(n);
          found = true;
          break;
        }
      }
      if (found) break;
    }
    expect(found).toBe(true);
  });

  it('limit <= 0 renvoie 0 sans parcours', () => {
    const puzzle = generate(createRng(dailySeed('relais', DAYS[0] as string)));
    expect(solve(puzzle, 0)).toBe(0);
    expect(solve(puzzle, -3)).toBe(0);
    expect(countShortestPaths(puzzle.start, puzzle.end, 0)).toBe(0);
  });

  it('solve renvoie 0 pour un mot inconnu', () => {
    expect(solve({ start: 'ZZZZ', end: 'ABRI', optimal: 1 })).toBe(0);
  });
});

describe('validateStep', () => {
  it('accepte un changement d’une lettre vers un mot connu', () => {
    expect(validateStep('PAIN', 'MAIN')).toBeNull();
    expect(validateStep('MAIN', 'MAIL')).toBeNull();
  });
  it('refuse les mots invalides', () => {
    expect(validateStep('PAIN', 'PAI')).not.toBeNull();
    expect(validateStep('PAIN', 'PAIN')).not.toBeNull();
    expect(validateStep('PAIN', 'MAIL')).not.toBeNull(); // deux lettres
    expect(validateStep('PAIN', 'PAIX')).toBeNull();
    expect(validateStep('PAIN', 'PAIZ')).toContain('dictionnaire');
    expect(validateStep('PAIN', 'PAIS')).toBeNull(); // mot accepté mais peu courant
    expect(validateStep('PAIN', 'pain')).not.toBeNull();
  });
  it('normalize retire accents, espaces et casse', () => {
    expect(normalize(' pâin ')).toBe('PAIN');
    expect(normalize('é t é')).toBe('ETE');
  });
});
