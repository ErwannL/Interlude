import type { GameDefinition } from '../../core/game';
import { t } from '../../i18n';
import { piece, settle } from '../../ui/pieces';
import './esquisse.css';
import { type EsquissePuzzle, type Mark, generate, isSolved, nextMark, replayClicks, satisfiedLines, solve } from './logic';

export type { EsquissePuzzle, Mark } from './logic';
export { generate, isSolved, solve, solveOne } from './logic';


export interface EsquisseState {
  marks: Mark[];
  /** Journal des clics (indices de cases) : le serveur le rejoue pour vérifier l'image et compter les coups. */
  clicks: number[];
}

/** Reprise : le journal de clics est rejoué ; sans journal valide, la partie repart de zéro. */
function readResume(puzzle: EsquissePuzzle, resume: unknown): { marks: Mark[]; clicks: number[] } {
  const clicks = (resume as Partial<EsquisseState> | null | undefined)?.clicks;
  if (Array.isArray(clicks) && clicks.every((c) => Number.isInteger(c))) {
    const marks = replayClicks(puzzle, clicks as number[]);
    if (marks) return { marks, clicks: [...(clicks as number[])] };
  }
  return { marks: new Array<Mark>(puzzle.size ** 2).fill(0), clicks: [] };
}

const clueText = (c: readonly number[]): string => (c.length === 0 ? '0' : c.join(' '));

export const esquisseGame: GameDefinition<EsquissePuzzle, EsquisseState> = {
  id: 'esquisse',
  name: 'Esquisse',
  icon: '🖼️',
  generate: (rng) => generate(rng),
  solve: (puzzle, limit) => solve(puzzle, limit),
  mount(container, puzzle, callbacks, options) {
    const n = puzzle.size;
    const { marks, clicks } = readResume(puzzle, options?.resume);
    let solved = false;

    const rule = document.createElement('p');
    rule.className = 'esquisse-rule';
    rule.textContent = t('esquisse.rule');
    const grid = document.createElement('div');
    grid.className = 'esquisse-grid';
    grid.style.setProperty('--n', String(n));
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', t('esquisse.grid', { n }));
    grid.setAttribute('aria-rowcount', String(n + 1));
    grid.setAttribute('aria-colcount', String(n + 1));
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.className = 'esquisse-rule';

    const buttons: HTMLButtonElement[] = [];
    const rowHeads: HTMLElement[] = [];
    const colHeads: HTMLElement[] = [];
    let active = 0;

    const refresh = (): void => {
      const sat = satisfiedLines(puzzle, marks);
      rowHeads.forEach((h, r) => (h.dataset.done = String(sat.rows[r])));
      colHeads.forEach((h, c) => (h.dataset.done = String(sat.cols[c])));
      buttons.forEach((b, i) => {
        const v = marks[i] as Mark;
        b.dataset.mark = String(v);
        if (b.dataset.cross !== String(v === 2)) {
          b.dataset.cross = String(v === 2);
          b.replaceChildren(...(v === 2 ? [piece('cross')] : []));
        }
        b.setAttribute('aria-disabled', String(solved));
        b.setAttribute('aria-label', t('esquisse.cell', { r: Math.floor(i / n) + 1, c: (i % n) + 1, mark: t(`esquisse.mark.${v}` as const) }));
        b.tabIndex = i === active ? 0 : -1;
      });
      status.textContent = solved ? t('esquisse.win') : '';
    };

    const cycle = (i: number): void => {
      if (solved) return;
      marks[i] = nextMark(marks[i] as Mark);
      settle(buttons[i]);
      clicks.push(i);
      callbacks.onMove();
      solved = isSolved(puzzle, marks);
      refresh();
      callbacks.onState?.({ marks: marks.slice(), clicks: [...clicks] } satisfies EsquisseState);
      if (solved) callbacks.onSolved();
    };

    const header = document.createElement('div');
    header.className = 'esquisse-row';
    header.setAttribute('role', 'row');
    const corner = document.createElement('div');
    corner.className = 'esquisse-corner';
    corner.setAttribute('role', 'columnheader');
    corner.setAttribute('aria-label', t('esquisse.clues'));
    header.appendChild(corner);
    puzzle.cols.forEach((clue, c) => {
      const h = document.createElement('div');
      h.className = 'esquisse-clue esquisse-clue-col';
      h.setAttribute('role', 'columnheader');
      h.setAttribute('aria-label', t('esquisse.col', { n: c + 1, clue: clue.length === 0 ? t('esquisse.noCell') : clue.join(', ') }));
      for (const v of clue.length === 0 ? [0] : clue) {
        const s = document.createElement('span');
        s.textContent = String(v);
        s.setAttribute('aria-hidden', 'true');
        h.appendChild(s);
      }
      colHeads.push(h);
      header.appendChild(h);
    });
    grid.appendChild(header);

    for (let r = 0; r < n; r++) {
      const row = document.createElement('div');
      row.className = 'esquisse-row';
      row.setAttribute('role', 'row');
      const head = document.createElement('div');
      head.className = 'esquisse-clue esquisse-clue-row';
      head.setAttribute('role', 'rowheader');
      const clue = puzzle.rows[r] as number[];
      head.setAttribute('aria-label', t('esquisse.row', { n: r + 1, clue: clue.length === 0 ? t('esquisse.noCell') : clue.join(', ') }));
      head.textContent = clueText(clue);
      rowHeads.push(head);
      row.appendChild(head);
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'esquisse-cell';
        // Espace/Entrée déclenchent nativement le clic d'un bouton.
        b.addEventListener('click', () => {
          active = i;
          cycle(i);
        });
        b.addEventListener('focus', () => {
          active = i;
          buttons.forEach((x, k) => (x.tabIndex = k === i ? 0 : -1));
        });
        b.addEventListener('keydown', (e) => {
          let t = -1;
          if (e.key === 'ArrowRight') t = r * n + Math.min(n - 1, c + 1);
          else if (e.key === 'ArrowLeft') t = r * n + Math.max(0, c - 1);
          else if (e.key === 'ArrowDown') t = Math.min(n - 1, r + 1) * n + c;
          else if (e.key === 'ArrowUp') t = Math.max(0, r - 1) * n + c;
          if (t >= 0) {
            e.preventDefault();
            buttons[t]?.focus();
          }
        });
        buttons.push(b);
        const cellEl = document.createElement('div');
        cellEl.className = 'esquisse-gridcell';
        cellEl.setAttribute('role', 'gridcell');
        cellEl.appendChild(b);
        row.appendChild(cellEl);
      }
      grid.appendChild(row);
    }

    container.append(rule, grid, status);
    solved = isSolved(puzzle, marks);
    refresh();
    // Un état repris déjà résolu : on le signale ; le socle ignore le doublon (recordSolvedDay est idempotent par jour).
    if (solved) callbacks.onSolved();
    return { destroy: () => container.replaceChildren() };
  },
};
