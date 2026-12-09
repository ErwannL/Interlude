// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { FALLBACK_ZONES, solve, type PausaPuzzle } from './logic';
import { pausaGame } from './index';

const puzzle: PausaPuzzle = { size: 7, zones: Array.from(FALLBACK_ZONES[0] as string, Number) };

/** Retrouve la solution unique par force brute (indices de cases). */
function solution(p: PausaPuzzle): number[] {
  const cols: number[] = [];
  let found: number[] = [];
  const rec = (r: number): boolean => {
    if (r === p.size) {
      found = cols.map((c, i) => i * p.size + c);
      return true;
    }
    for (let c = 0; c < p.size; c++) {
      if (cols.includes(c) || (r > 0 && Math.abs(c - (cols[r - 1] as number)) <= 1)) continue;
      if (cols.some((cc, i) => p.zones[i * p.size + cc] === p.zones[r * p.size + c])) continue;
      cols.push(c);
      if (rec(r + 1)) return true;
      cols.pop();
    }
    return false;
  };
  rec(0);
  return found;
}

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
