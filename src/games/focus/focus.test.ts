import { describe, expect, it } from 'vitest';
import { createRng, dailySeed, dayKey } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { focusGame } from './index';
import { flip, initialState, isValidLayout, resolveMismatch } from './logic';
import type { FocusPuzzle } from './logic';

const days = Array.from({ length: 100 }, (_, i) => dayKey(new Date(Date.UTC(2026, 11, 8 + i))));
const gen = (day: string): FocusPuzzle => focusGame.generate(createRng(dailySeed('focus', day)));

describe('génération', () => {
  it(`${UNIQUENESS_DAYS} jours consécutifs : disposition valide (solve = 1)`, () => {
    for (const day of uniquenessDays) expect(focusGame.solve?.(gen(day))).toBe(1);
  });
  it('est déterministe', () => {
    for (const day of days.slice(0, 10)) expect(gen(day)).toEqual(gen(day));
  });
  it("varie d'un jour à l'autre", () => {
    const layouts = new Set(days.map((d) => gen(d).cards.join('|')));
    expect(layouts.size).toBeGreaterThan(95);
    expect(gen(days[0] as string)).not.toEqual(gen(days[1] as string));
  });
  it('solve rejette les dispositions invalides', () => {
    expect(focusGame.solve?.({ cards: ['☕', '☕', '📎'] })).toBe(0);
    expect(isValidLayout({ cards: Array<string>(16).fill('☕') })).toBe(false);
    const cards = [...gen(days[0] as string).cards];
    cards[0] = cards[1] === cards[0] ? '📎' : (cards[1] as string);
    expect(isValidLayout({ cards: cards.map((c, i) => (i === 0 ? '🧿' : c)) })).toBe(false);
  });
});

describe('machine d’états', () => {
  const puzzle = gen(days[0] as string);
  const partner = (i: number): number =>
    puzzle.cards.findIndex((c, k) => k !== i && c === puzzle.cards[i]);
  const other = (i: number): number => puzzle.cards.findIndex((c) => c !== puzzle.cards[i]);

  it('première carte, puis paire trouvée', () => {
    let r = flip(initialState(puzzle), 0);
    expect(r.event).toBe('first');
    r = flip(r.state, partner(0));
    expect(r.event).toBe('match');
    expect(r.state.matched).toHaveLength(2);
    expect(r.state.moves).toBe(1);
    expect(r.state.open).toEqual([]);
  });
  it('échec : cartes ouvertes, entrée bloquée, puis retournées', () => {
    let r = flip(initialState(puzzle), 0);
    r = flip(r.state, other(0));
    expect(r.event).toBe('mismatch');
    expect(r.state.open).toHaveLength(2);
    expect(flip(r.state, 5).event).toBe('ignored');
    const s = resolveMismatch(r.state);
    expect(s.open).toEqual([]);
    expect(s.moves).toBe(1);
    expect(flip(s, 5).event).toBe('first');
  });
  it('ignore la même carte et les cartes appariées', () => {
    const r = flip(initialState(puzzle), 0);
    expect(flip(r.state, 0).event).toBe('ignored');
    const m = flip(r.state, partner(0)).state;
    expect(flip(m, 0).event).toBe('ignored');
  });
  it('fin de partie quand les 8 paires sont trouvées', () => {
    let s = initialState(puzzle);
    for (let i = 0; i < 16; i++) {
      if (s.matched.includes(i)) continue;
      s = flip(flip(s, i).state, partner(i)).state;
    }
    expect(s.status).toBe('won');
    expect(s.moves).toBe(8);
    expect(flip(s, 0).event).toBe('ignored');
  });
});
