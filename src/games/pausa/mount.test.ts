// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { FALLBACKS, solve, solveOne, type PausaPuzzle } from './logic';
import { pausaGame } from './index';

const puzzle: PausaPuzzle = {
  size: 7,
  zones: Array.from((FALLBACKS[0] as (typeof FALLBACKS)[number]).zones, Number),
  clues: Array.from((FALLBACKS[0] as (typeof FALLBACKS)[number]).clues, (c) => (c === '.' ? -1 : Number(c))),
};

const solution = (p: PausaPuzzle): number[] => solveOne(p) as number[];

const callbacks = () => ({ onMove: vi.fn(), onSolved: vi.fn(), onState: vi.fn() });
const cellsOf = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLButtonElement>('.pausa-cell'));

describe('pausa mount', () => {
  it('appelle onSolved à la reprise d’une grille résolue', () => {
    expect(solve(puzzle)).toBe(1);
    const marks = new Array<number>(49).fill(0);
    for (const i of solution(puzzle)) marks[i] = 2;
    const cb = callbacks();
    pausaGame.mount(document.createElement('div'), puzzle, cb, { resume: { marks, clicks: solution(puzzle).flatMap((i) => [i, i]) } });
    expect(cb.onSolved).toHaveBeenCalledTimes(1);
  });

  it('un siège ne reçoit pas de pupitre et affiche son chiffre', () => {
    const container = document.createElement('div');
    const cb = callbacks();
    pausaGame.mount(container, puzzle, cb);
    const cells = cellsOf(container);
    const seat = puzzle.clues.findIndex((c) => c >= 0);
    cells[seat]?.click();
    expect(cb.onMove).not.toHaveBeenCalled();
    expect(cells[seat]?.querySelector('.seat')?.textContent).toBe(String(puzzle.clues[seat]));
    expect(cells[seat]?.getAttribute('aria-label')).toContain('siège');
    const free = puzzle.clues.findIndex((c) => c < 0);
    cells[free]?.click();
    expect(cb.onMove).toHaveBeenCalledTimes(1);
  });

  it('ne signale pas résolu pour une reprise incomplète ou invalide', () => {
    const cb = callbacks();
    pausaGame.mount(document.createElement('div'), puzzle, cb, { resume: { marks: [9] } });
    expect(cb.onSolved).not.toHaveBeenCalled();
  });

  it('roving tabindex : un seul 0, suit le clic et les flèches', () => {
    const container = document.createElement('div');
    document.body.append(container);
    pausaGame.mount(container, puzzle, callbacks());
    const cells = cellsOf(container);
    const zeros = () => cells.filter((c) => c.tabIndex === 0);
    expect(zeros()).toEqual([cells[0]]);

    cells[10]?.click();
    expect(zeros()).toEqual([cells[10]]);

    cells[10]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(zeros()).toEqual([cells[11]]);
    expect(document.activeElement).toBe(cells[11]);
    container.remove();
  });
});
