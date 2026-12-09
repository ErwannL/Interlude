// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { sprintGame } from './index';
import { CARDS_PER_COLUMN, CATALOG, COLUMNS, generate, matchingColumns, solve } from './logic';

const day = (i: number): string => new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10);
const puzzleFor = (i: number) => generate(createRng(dailySeed('sprint', day(i))));

describe('sprint logique', () => {
  it(`${UNIQUENESS_DAYS} graines : chaque carte a exactement une colonne, solution unique`, () => {
    for (const dayStr of uniquenessDays) {
      const p = generate(createRng(dailySeed('sprint', dayStr)));
      expect(p.cards).toHaveLength(COLUMNS.length * CARDS_PER_COLUMN);
      expect(new Set(p.cards.map((c) => c.id)).size).toBe(p.cards.length);
      for (const c of p.cards) expect(matchingColumns(c.text)).toEqual([c.column]);
      expect(solve(p, 2)).toBe(1);
      expect(solve(p, 0)).toBe(0);
    }
  });
  it('catalogue sans ambiguïté, génération déterministe', () => {
    for (const c of CATALOG) expect(matchingColumns(c.text)).toEqual([c.column]);
    expect(puzzleFor(3)).toEqual(puzzleFor(3));
  });
  it('solve renvoie 0 si la colonne attendue ne correspond pas à l’indice', () => {
    const first = puzzleFor(0).cards[0]!;
    const other = COLUMNS.find((c) => c.id !== first.column)!.id;
    expect(solve({ cards: [{ ...first, column: other }] })).toBe(0);
  });
});

function setup(resume?: unknown) {
  const puzzle = puzzleFor(0);
  const root = document.createElement('div');
  document.body.append(root);
  const calls = { moves: 0, solved: 0, states: [] as unknown[] };
  sprintGame.mount(
    root,
    puzzle,
    { onMove: () => calls.moves++, onSolved: () => calls.solved++, onState: (s) => calls.states.push(s) },
    resume === undefined ? undefined : { resume },
  );
  const cols = [...root.querySelectorAll<HTMLElement>('.sprint-col')];
  const msg = root.querySelector('.sprint-message') as HTMLElement;
  const left = () => root.querySelectorAll('.sprint-queue .sprint-card').length;
  return { puzzle, root, calls, cols, msg, left };
}
const idx = (id: string) => COLUMNS.findIndex((c) => c.id === id);

describe('mount Sprint', () => {
  it('mauvaise colonne : erreur comptée, carte reste ; bonne colonne : rangée', () => {
    const { puzzle, calls, cols, msg, left } = setup();
    const first = puzzle.cards[0]!;
    cols[(idx(first.column) + 1) % 3]!.click();
    expect(msg.textContent).toContain('+5 s');
    expect(left()).toBe(12);
    expect(calls.moves).toBe(1);
    cols[idx(first.column)]!.click();
    expect(left()).toBe(11);
    expect(calls.states.at(-1)).toEqual({
      placed: [first.id],
      errors: 1,
      log: [
        [first.id, (idx(first.column) + 1) % 3],
        [first.id, idx(first.column)],
      ],
    });
  });
  it('touches 1/2/3 jusqu’à la résolution', () => {
    const { puzzle, calls, left } = setup();
    for (const c of puzzle.cards) document.dispatchEvent(new KeyboardEvent('keydown', { key: String(idx(c.column) + 1) }));
    expect(left()).toBe(0);
    expect(calls.solved).toBe(1);
  });
  it('clic sur une carte puis colonne', () => {
    const { puzzle, root, cols, left } = setup();
    const c = puzzle.cards[5]!;
    (root.querySelector(`[data-id="${c.id}"]`) as HTMLElement).click();
    cols[idx(c.column)]!.click();
    expect(left()).toBe(11);
    expect(root.querySelector(`[data-id="${c.id}"]`)).toBeNull();
  });
  it('reprise partielle et reprise déjà résolue', () => {
    const p = puzzleFor(0);
    const part = setup({ log: [[p.cards[0]!.id, idx(p.cards[0]!.column)], [999, 0]] });
    // Journal invalide (carte inconnue) : on repart de zéro.
    expect(part.left()).toBe(12);
    const ok = setup({ log: [[p.cards[0]!.id, (idx(p.cards[0]!.column) + 1) % 3], [p.cards[0]!.id, idx(p.cards[0]!.column)]] });
    expect(ok.left()).toBe(11);
    expect(ok.calls.solved).toBe(0);
    const done = setup({ log: p.cards.map((c) => [c.id, idx(c.column)]) });
    expect(done.calls.solved).toBe(1);
  });
});

describe('Sprint pénalité de temps', () => {
  it('chaque erreur signale 5000 ms via onPenalty, avant la sauvegarde d’état ; pas pour une bonne réponse', () => {
    const puzzle = puzzleFor(0);
    const root = document.createElement('div');
    document.body.append(root);
    const events: string[] = [];
    sprintGame.mount(root, puzzle, {
      onMove: () => {},
      onSolved: () => {},
      onPenalty: (ms) => events.push(`penalty:${ms}`),
      onState: () => events.push('state'),
    });
    const cols = [...root.querySelectorAll<HTMLElement>('.sprint-col')];
    const first = puzzle.cards[0]!;
    cols[(idx(first.column) + 1) % 3]!.click();
    cols[(idx(first.column) + 2) % 3]!.click();
    cols[idx(first.column)]!.click();
    expect(events).toEqual(['penalty:5000', 'state', 'penalty:5000', 'state', 'state']);
  });
});

describe('Sprint mode détendu', () => {
  it('une erreur ne signale aucune pénalité et le message le dit', () => {
    const puzzle = puzzleFor(0);
    const root = document.createElement('div');
    document.body.append(root);
    const penalties: number[] = [];
    sprintGame.mount(
      root,
      puzzle,
      { onMove: () => {}, onSolved: () => {}, onPenalty: (ms) => penalties.push(ms) },
      { mode: 'relaxed' },
    );
    expect(root.querySelector('.sprint > p')?.textContent).toMatch(/Mode détendu.*aucune pénalité.*pas classé/);
    const cols = [...root.querySelectorAll<HTMLElement>('.sprint-col')];
    const first = puzzle.cards[0]!;
    cols[(idx(first.column) + 1) % 3]!.click();
    expect(penalties).toEqual([]);
    expect(root.querySelector('.sprint-message')?.textContent).toMatch(/Sans pénalité.*1 erreur/);
  });
});
