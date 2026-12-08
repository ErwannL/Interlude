import { describe, expect, it } from 'vitest';
import { createRng, dailyRng, dailySeed, dayKey } from './seed';

describe('dayKey', () => {
  it('formate en UTC', () => {
    expect(dayKey(new Date('2026-12-08T23:59:59Z'))).toBe('2026-12-08');
    expect(dayKey(new Date('2026-12-09T00:00:00Z'))).toBe('2026-12-09');
  });
});

describe('dailySeed', () => {
  it('est déterministe', () => {
    expect(dailySeed('pausa', '2026-12-08')).toBe(dailySeed('pausa', '2026-12-08'));
  });
  it('change avec la date et avec le jeu', () => {
    expect(dailySeed('pausa', '2026-12-08')).not.toBe(dailySeed('pausa', '2026-12-09'));
    expect(dailySeed('pausa', '2026-12-08')).not.toBe(dailySeed('respire', '2026-12-08'));
  });
  it('est un entier 32 bits non signé', () => {
    const s = dailySeed('x', '2026-01-01');
    expect(Number.isInteger(s)).toBe(true);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThan(2 ** 32);
  });
});

describe('createRng', () => {
  const seq = (seed: number): number[] => {
    const r = createRng(seed);
    return Array.from({ length: 20 }, () => r.next());
  };
  it('même graine = même séquence', () => {
    expect(seq(42)).toEqual(seq(42));
  });
  it('graines différentes = séquences différentes', () => {
    expect(seq(1)).not.toEqual(seq(2));
  });
  it('séquence figée (non-régression inter-équipes)', () => {
    expect(seq(123).slice(0, 3).map((x) => x.toFixed(6))).toMatchInlineSnapshot(`
      [
        "0.787252",
        "0.178544",
        "0.495316",
      ]
    `);
  });
  it('next reste dans [0,1)', () => {
    for (const v of seq(7)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  it('int respecte les bornes incluses', () => {
    const r = createRng(5);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(3, 6));
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
    expect(() => r.int(5, 1)).toThrow(RangeError);
  });
  it('pick renvoie un élément et refuse un tableau vide', () => {
    const r = createRng(9);
    expect(['a', 'b', 'c']).toContain(r.pick(['a', 'b', 'c']));
    expect(() => r.pick([])).toThrow(RangeError);
  });
  it('shuffle est une permutation déterministe sans muter l’entrée', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = createRng(11).shuffle(input);
    const b = createRng(11).shuffle(input);
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('dailyRng = createRng(dailySeed)', () => {
    expect(dailyRng('g', '2026-12-08').next()).toBe(createRng(dailySeed('g', '2026-12-08')).next());
  });
});
