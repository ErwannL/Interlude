import { describe, expect, it } from 'vitest';
import type { Entry } from './backend';
import { compareResults, judge, rankEntries } from './ranking';

const e = (id: string, timeMs: number, moves: number, solved = true, displayName = id): Entry => ({
  player: { id, displayName },
  timeMs,
  moves,
  solved,
});

describe('classement', () => {
  it('résolus d’abord, puis temps, puis coups', () => {
    const ranked = rankEntries([e('a', 10, 5, false), e('b', 50, 9), e('c', 50, 4), e('d', 20, 99)]);
    expect(ranked.map((x) => x.player.id)).toEqual(['d', 'c', 'b', 'a']);
  });

  it('est déterministe : égalité départagée par pseudonyme puis identifiant, indépendamment de l’ordre d’entrée', () => {
    const list = [e('2', 5, 5, true, 'Zoé'), e('1', 5, 5, true, 'Anna'), e('0', 5, 5, true, 'Anna')];
    const a = rankEntries(list).map((x) => x.player.id);
    const b = rankEntries([...list].reverse()).map((x) => x.player.id);
    expect(a).toEqual(['0', '1', '2']);
    expect(b).toEqual(a);
  });

  it('ne modifie pas le tableau d’origine', () => {
    const list = [e('b', 2, 1), e('a', 1, 1)];
    rankEntries(list);
    expect(list[0]?.player.id).toBe('b');
  });

  it('compareResults : un raté est toujours derrière un résolu', () => {
    expect(compareResults({ solved: false, timeMs: 1, moves: 1 }, { solved: true, timeMs: 999, moves: 99 })).toBeGreaterThan(0);
  });

  it('judge : gagné, perdu, égalité', () => {
    const target = { timeMs: 1000, moves: 10 };
    expect(judge({ solved: true, timeMs: 900, moves: 20 }, target)).toBe('won');
    expect(judge({ solved: true, timeMs: 1000, moves: 9 }, target)).toBe('won');
    expect(judge({ solved: true, timeMs: 1000, moves: 10 }, target)).toBe('draw');
    expect(judge({ solved: true, timeMs: 1100, moves: 1 }, target)).toBe('lost');
    expect(judge({ solved: false, timeMs: 1, moves: 1 }, target)).toBe('lost');
  });
});
