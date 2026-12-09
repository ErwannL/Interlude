import type { GameDefinition } from '../../core/game';
import './passerelles.css';
import {
  type PasserellesPuzzle,
  RESET,
  cycleEdge,
  degrees,
  edgesOf,
  generate,
  isSolved,
  replayActions,
  solve,
} from './logic';

export type { PasserellesPuzzle } from './logic';
export { generate, isSolved, solve, solveOne } from './logic';

export interface PasserellesState {
  /** Ponts posés (0 à 2) pour chaque liaison possible, dans l'ordre de `edgesOf`. */
  bridges: number[];
  /** Journal des actions (liaison jouée, RESET) : le serveur le rejoue pour vérifier le plan et compter les coups. */
  actions: number[];
}

const SVG_NS = 'http://www.w3.org/2000/svg';

type Dir = 'ArrowUp' | 'ArrowRight' | 'ArrowDown' | 'ArrowLeft';
const DIR_STEP: Record<Dir, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowRight: [0, 1],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
};
const DIR_WORD: Record<Dir, string> = { ArrowUp: 'haut', ArrowRight: 'droite', ArrowDown: 'bas', ArrowLeft: 'gauche' };

/** Reprise : le journal est rejoué ; sans journal valide, la partie repart de zéro. */
function readResume(puzzle: PasserellesPuzzle, resume: unknown): { bridges: number[]; actions: number[] } {
  const none = { bridges: edgesOf(puzzle).map(() => 0), actions: [] as number[] };
  if (typeof resume !== 'object' || resume === null) return none;
  const actions = (resume as { actions?: unknown }).actions;
  if (!Array.isArray(actions) || !actions.every((x) => Number.isInteger(x))) return none;
  const replay = replayActions(puzzle, actions as number[]);
  return replay ? { bridges: replay.bridges, actions: [...(actions as number[])] } : none;
}

export const passerellesGame: GameDefinition<PasserellesPuzzle, PasserellesState> = {
  id: 'passerelles',
  name: 'Passerelles',
  icon: '🌉',
  generate: (rng) => generate(rng),
  solve: (puzzle, limit) => solve(puzzle, limit),
  mount(container, puzzle, callbacks, options) {
    const n = puzzle.size;
    const edges = edgesOf(puzzle);
    const resumed = readResume(puzzle, options?.resume);
    const bridges = resumed.bridges;
    const log = resumed.actions;
    let solved = isSolved(puzzle, bridges);
    let selected = -1;
    let active = 0;
    let message = '';

    /** Liaison entre deux îlots (indice dans `edges`), ou -1 s'ils ne sont pas voisins. */
    const edgeBetween = new Map<string, number>();
    edges.forEach((e, k) => edgeBetween.set(`${e.a}:${e.b}`, k));
    const edgeOf = (x: number, y: number): number => edgeBetween.get(`${Math.min(x, y)}:${Math.max(x, y)}`) ?? -1;

    /** Voisin d'un îlot dans une direction (premier îlot rencontré), ou -1. */
    const islandAt = new Map<number, number>();
    puzzle.islands.forEach((isl, k) => islandAt.set(isl.cell, k));
    const neighbour = (i: number, dir: Dir): number => {
      const [dr, dc] = DIR_STEP[dir];
      let r = Math.floor((puzzle.islands[i] as { cell: number }).cell / n) + dr;
      let c = ((puzzle.islands[i] as { cell: number }).cell % n) + dc;
      while (r >= 0 && r < n && c >= 0 && c < n) {
        const k = islandAt.get(r * n + c);
        if (k !== undefined) return k;
        r += dr;
        c += dc;
      }
      return -1;
    };

    const rule = document.createElement('p');
    rule.className = 'pass-rule';
    rule.textContent =
      'Reliez les îlots par des ponts droits, sans croisement : chaque îlot porte autant de ponts que son numéro (2 au plus entre deux îlots) et tous forment un seul réseau. ' +
      'Souris ou doigt : touchez un îlot puis un voisin, encore pour 2 ponts, encore pour les retirer. ' +
      'Clavier : Tab ou flèches pour changer d’îlot, Espace pour le sélectionner, puis une flèche pour poser un pont ; Échap désélectionne.';

    const board = document.createElement('div');
    board.className = 'pass-board';
    board.style.setProperty('--n', String(n));
    board.setAttribute('role', 'group');
    board.setAttribute('aria-label', `Plan Passerelles ${n} par ${n}, ${puzzle.islands.length} îlots`);
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
    svg.setAttribute('class', 'pass-svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    board.appendChild(svg);

    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.className = 'pass-rule pass-status';
    const actionsBar = document.createElement('div');
    actionsBar.className = 'pass-actions';
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn';
    resetBtn.textContent = 'Recommencer';
    actionsBar.append(resetBtn);

    const buttons: HTMLButtonElement[] = [];

    const centre = (cell: number): [number, number] => [(cell % n) + 0.5, Math.floor(cell / n) + 0.5];

    const drawBridges = (): void => {
      svg.replaceChildren();
      edges.forEach((e, k) => {
        const w = bridges[k] as number;
        if (w === 0) return;
        const [x1, y1] = centre((puzzle.islands[e.a] as { cell: number }).cell);
        const [x2, y2] = centre((puzzle.islands[e.b] as { cell: number }).cell);
        const horizontal = y1 === y2;
        const offsets = w === 2 ? [-0.09, 0.09] : [0];
        for (const o of offsets) {
          const line = document.createElementNS(SVG_NS, 'line');
          line.setAttribute('x1', String(horizontal ? x1 : x1 + o));
          line.setAttribute('x2', String(horizontal ? x2 : x2 + o));
          line.setAttribute('y1', String(horizontal ? y1 + o : y1));
          line.setAttribute('y2', String(horizontal ? y2 + o : y2));
          line.setAttribute('class', 'pass-bridge');
          line.dataset.edge = String(k);
          svg.appendChild(line);
        }
      });
    };

    const refresh = (): void => {
      drawBridges();
      const deg = degrees(puzzle, bridges);
      let done = 0;
      buttons.forEach((b, i) => {
        const isl = puzzle.islands[i] as { cell: number; count: number };
        const d = deg[i] as number;
        const state = d === isl.count ? 'done' : d > isl.count ? 'over' : 'open';
        if (state === 'done') done++;
        b.dataset.state = state;
        b.dataset.selected = String(i === selected);
        b.setAttribute('aria-pressed', String(i === selected));
        b.setAttribute('aria-disabled', String(solved));
        b.setAttribute(
          'aria-label',
          `Îlot ligne ${Math.floor(isl.cell / n) + 1}, colonne ${(isl.cell % n) + 1}, ${isl.count} pont${isl.count > 1 ? 's' : ''} : ` +
            (state === 'done' ? 'complet' : state === 'over' ? `${d - isl.count} en trop` : `${isl.count - d} à poser`) +
            (i === selected ? ', sélectionné' : ''),
        );
        b.tabIndex = i === active ? 0 : -1;
      });
      resetBtn.disabled = log.length === 0 || bridges.every((w) => w === 0);
      if (solved) status.textContent = 'Bravo, tous les îlots sont reliés !';
      else if (message) status.textContent = message;
      else if (selected >= 0)
        status.textContent = 'Îlot sélectionné : touchez un voisin (ou une flèche) pour poser, doubler ou retirer un pont.';
      else status.textContent = `Îlots complets : ${done} / ${puzzle.islands.length}.`;
    };

    const emit = (): void => {
      callbacks.onState?.({ bridges: bridges.slice(), actions: [...log] } satisfies PasserellesState);
    };

    /** Fait tourner le pont entre deux îlots voisins. */
    const bridge = (x: number, y: number): void => {
      const e = edgeOf(x, y);
      if (solved || e < 0) return;
      const r = cycleEdge(puzzle, bridges, e);
      message = r.message;
      if (!r.changed) {
        refresh();
        return;
      }
      bridges.splice(0, bridges.length, ...r.bridges);
      log.push(e);
      callbacks.onMove();
      solved = isSolved(puzzle, bridges);
      if (solved) selected = -1;
      emit();
      refresh();
      if (solved) callbacks.onSolved();
    };

    /** Appui sur un îlot : sélectionne, désélectionne, ou pose un pont vers l'îlot sélectionné s'ils sont voisins. */
    const press = (i: number): void => {
      if (solved) return;
      message = '';
      active = i;
      if (selected === i) selected = -1;
      else if (selected >= 0 && edgeOf(selected, i) >= 0) {
        bridge(selected, i);
        return;
      } else {
        if (selected >= 0) message = 'Ces deux îlots ne sont pas voisins : sélection déplacée.';
        selected = i;
      }
      refresh();
    };

    const reset = (): void => {
      if (bridges.every((w) => w === 0)) return;
      bridges.fill(0);
      log.push(RESET);
      message = '';
      solved = false;
      selected = -1;
      emit();
      refresh();
      buttons[active]?.focus();
    };

    puzzle.islands.forEach((isl, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn pass-island';
      b.style.setProperty('--r', String(Math.floor(isl.cell / n)));
      b.style.setProperty('--c', String(isl.cell % n));
      const num = document.createElement('span');
      num.className = 'pass-num';
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(isl.count);
      b.appendChild(num);
      // Espace et Entrée déclenchent nativement le clic d'un bouton ; la souris et le tactile aussi.
      b.addEventListener('click', () => press(i));
      b.addEventListener('focus', () => {
        active = i;
        buttons.forEach((x, k) => (x.tabIndex = k === i ? 0 : -1));
      });
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (selected < 0) return;
          e.preventDefault();
          selected = -1;
          message = '';
          refresh();
          return;
        }
        if (!(e.key in DIR_STEP)) return;
        const dir = e.key as Dir;
        e.preventDefault();
        const t = neighbour(i, dir);
        if (t < 0) {
          if (selected >= 0 && selected === i) {
            message = `Aucun îlot à ${DIR_WORD[dir]}.`;
            refresh();
          }
          return;
        }
        // Îlot sélectionné : la flèche pose le pont ; sinon elle déplace le focus.
        if (selected === i && !solved) {
          message = '';
          bridge(i, t);
          buttons[i]?.focus();
        } else {
          buttons[t]?.focus();
        }
      });
      buttons.push(b);
      board.appendChild(b);
    });

    resetBtn.addEventListener('click', reset);

    container.append(rule, board, status, actionsBar);
    refresh();
    // Un état repris déjà résolu : on le signale ; le socle ignore le doublon (recordSolvedDay est idempotent par jour).
    if (solved) callbacks.onSolved();
    return { destroy: () => container.replaceChildren() };
  },
};
