import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCEPTED, SOLUTIONS, normalize } from './words';

// Dictionnaire de référence (MIT), utilisé uniquement par les tests.
const raw = JSON.parse(
  readFileSync(new URL('../../../node_modules/an-array-of-french-words/index.json', import.meta.url), 'utf8'),
) as string[];
const reference = new Set(raw.map((w) => normalize(w)));

describe('dictionnaire de référence', () => {
  it('toutes les solutions existent en français', () => {
    expect(SOLUTIONS.filter((w) => !reference.has(w))).toEqual([]);
  });
  it('tous les mots acceptés existent en français', () => {
    expect(ACCEPTED.filter((w) => !reference.has(w))).toEqual([]);
  });
});
