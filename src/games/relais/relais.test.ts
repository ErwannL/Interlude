import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { MAX_STEPS, MIN_STEPS, countShortestPaths, generate, normalize, shortestLength, solve, validateStep } from './logic';
import { WORDS } from './words';

const DAYS = Array.from({ length: 100 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 11, 8 + i));
  return d.toISOString().slice(0, 10);
});

describe('dictionnaire', () => {
  it('contient des mots [A-Z]{4} uniquement, sans doublon', () => {
    for (const w of WORDS) expect(w).toMatch(/^[A-Z]{4}$/);
    expect(new Set(WORDS).size).toBe(WORDS.length);
    expect(WORDS.length).toBeGreaterThan(500);
  });
});

describe('generate / solve', () => {
  it('100 graines : plus court chemin entre 4 et 6 étapes, et unique', () => {
    for (const day of DAYS) {
      const puzzle = generate(createRng(dailySeed('relais', day)));
      expect(shortestLength(puzzle.start, puzzle.end)).toBe(puzzle.optimal);
      expect(puzzle.optimal).toBeGreaterThanOrEqual(MIN_STEPS);
      expect(puzzle.optimal).toBeLessThanOrEqual(MAX_STEPS);
      expect(solve(puzzle)).toBe(1);
      expect(solve(puzzle, 5)).toBe(1);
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
    for (const start of WORDS.slice(0, 80)) {
      for (const end of WORDS.slice(0, 80)) {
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
    expect(validateStep('PAIN', 'pain')).not.toBeNull();
  });
  it('normalize retire accents, espaces et casse', () => {
    expect(normalize(' pâin ')).toBe('PAIN');
    expect(normalize('é t é')).toBe('ETE');
  });
});
