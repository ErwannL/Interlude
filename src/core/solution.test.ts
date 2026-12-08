import { describe, expect, it } from 'vitest';
import { createMemoryStore, loadSolution, saveSolution } from './storage';

describe('solution sauvegardée', () => {
  it('enregistre et relit l\'état final ; le premier enregistré fait foi', () => {
    const store = createMemoryStore();
    expect(loadSolution('pausa', '2026-12-09', store)).toBeUndefined();
    expect(saveSolution('pausa', '2026-12-09', { marks: [2] }, store)).toBe(true);
    expect(saveSolution('pausa', '2026-12-09', { marks: [0] }, store)).toBe(true);
    expect(loadSolution('pausa', '2026-12-09', store)).toEqual({ marks: [2] });
    expect(loadSolution('pausa', '2026-12-10', store)).toBeUndefined();
  });

  it('ignore un état absent', () => {
    const store = createMemoryStore();
    expect(saveSolution('pausa', '2026-12-09', undefined, store)).toBe(false);
  });
});
