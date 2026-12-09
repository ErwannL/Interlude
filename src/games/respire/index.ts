import type { GameDefinition } from '../../core/game';
import './respire.css';
import {
  type RespirePuzzle,
  RESET,
  UNDO,
  generate,
  isSolved,
  PAUSE,
  TURN,
  isValidPath,
  kindAt,
  maxNumber,
  neighbors,
  nextNumber as nextNumberOf,
  replayActions,
  solve,
  stepPath,
} from './logic';

export type { RespirePuzzle } from './logic';
export { generate, isSolved, isValidPath, solve, solveOne } from './logic';

export interface RespireState {
  path: number[];
  /** Journal des actions (cases, UNDO, RESET) : le serveur le rejoue pour compter les coups. */
  actions: number[];
}

/** Reprise : le journal est rejoué ; sans journal valide, la partie repart de zéro. */
function readResume(puzzle: RespirePuzzle, resume: unknown): { path: number[]; actions: number[] } {
  const none = { path: [], actions: [] };
  if (typeof resume !== 'object' || resume === null) return none;
  const actions = (resume as { actions?: unknown }).actions;
  if (!Array.isArray(actions) || !actions.every((x) => Number.isInteger(x))) return none;
  const replay = replayActions(puzzle, actions as number[]);
  return replay && isValidPath(puzzle, replay.path) ? { path: replay.path, actions: [...(actions as number[])] } : none;
}

export const respireGame: GameDefinition<RespirePuzzle, RespireState> = {
  id: 'respire',
  name: 'Respire',
  icon: '🌬️',
  generate: (rng) => generate(rng),
  solve: (puzzle, limit) => solve(puzzle, limit),
  mount(container, puzzle, callbacks, options) {
    const n = puzzle.size;
    const total = n * n;
    const k = maxNumber(puzzle.numbers);
    const resumed = readResume(puzzle, options?.resume);
    const path = resumed.path;
    const log = resumed.actions;
    let solved = isSolved(puzzle, path);
    let active = path.length > 0 ? (path[path.length - 1] as number) : puzzle.numbers.indexOf(1);
    let message = '';
    let dragging = false;
    let lastDragCell = -1;

    const rule = document.createElement('p');
    rule.className = 'respire-rule';
    rule.textContent =
      `Tracez le souffle : un seul chemin qui part de 1, passe par les repères dans l’ordre jusqu’à ${k} et couvre toutes les cases. ` +
      'Sur une pause ⏸ le souffle file tout droit ; sur un virage ↱ il tourne. ' +
      'Souris ou doigt : glissez. Clavier : Entrée sur le 1, puis les flèches ; Retour arrière annule.';
    const grid = document.createElement('div');
    grid.className = 'respire-grid';
    grid.style.setProperty('--n', String(n));
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', `Grille Respire ${n} par ${n}`);
    grid.setAttribute('aria-rowcount', String(n));
    grid.setAttribute('aria-colcount', String(n));
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.className = 'respire-rule respire-status';
    const actions = document.createElement('div');
    actions.className = 'respire-actions';
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'btn';
    undoBtn.textContent = 'Annuler le dernier pas';
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn';
    resetBtn.textContent = 'Recommencer';
    actions.append(undoBtn, resetBtn);

    const buttons: HTMLButtonElement[] = [];
    const linkEls: Record<'u' | 'r' | 'd' | 'l', HTMLSpanElement>[] = [];

    const dirOf = (from: number, to: number): 'u' | 'r' | 'd' | 'l' =>
      to === from - n ? 'u' : to === from + 1 ? 'r' : to === from + n ? 'd' : 'l';

    /** Prochain numéro à franchir. */
    const nextNumber = (): number => nextNumberOf(puzzle, path);

    const refresh = (): void => {
      const step = new Map<number, number>();
      path.forEach((c, idx) => step.set(c, idx));
      const head = path.length > 0 ? (path[path.length - 1] as number) : -1;
      buttons.forEach((b, i) => {
        const v = puzzle.numbers[i] as number;
        const kind = kindAt(puzzle, i);
        const idx = step.get(i);
        const inPath = idx !== undefined;
        b.dataset.num = v === 0 ? '' : String(v);
        b.dataset.path = String(inPath);
        b.dataset.head = String(i === head);
        b.setAttribute('aria-disabled', String(solved));
        b.setAttribute(
          'aria-label',
          `Ligne ${Math.floor(i / n) + 1}, colonne ${(i % n) + 1}` +
            (v !== 0 ? `, numéro ${v}` : '') +
            (kind === PAUSE ? ', pause : à traverser tout droit' : kind === TURN ? ', virage : le souffle tourne' : '') +
            (inPath ? `, étape ${idx + 1} du tracé${i === head ? ', extrémité' : ''}` : ', libre'),
        );
        b.tabIndex = i === active ? 0 : -1;
        const links = linkEls[i] as Record<'u' | 'r' | 'd' | 'l', HTMLSpanElement>;
        for (const d of ['u', 'r', 'd', 'l'] as const) links[d].hidden = true;
        if (inPath) {
          const prev = idx > 0 ? (path[idx - 1] as number) : -1;
          const next = idx < path.length - 1 ? (path[idx + 1] as number) : -1;
          if (prev >= 0) links[dirOf(i, prev)].hidden = false;
          if (next >= 0) links[dirOf(i, next)].hidden = false;
        }
      });
      undoBtn.disabled = solved || path.length === 0;
      resetBtn.disabled = path.length === 0;
      if (solved) status.textContent = 'Bravo, tout le chemin est tracé !';
      else if (message) status.textContent = message;
      else if (path.length === 0) status.textContent = 'Commencez par la case 1.';
      else status.textContent = `Tracé : ${path.length} / ${total} cases. Prochain numéro : ${Math.min(nextNumber(), k)}.`;
    };

    const commit = (changed: boolean, count: boolean): void => {
      if (!changed) return;
      if (count) callbacks.onMove();
      solved = isSolved(puzzle, path);
      callbacks.onState?.({ path: path.slice(), actions: [...log] } satisfies RespireState);
      if (path.length > 0) active = path[path.length - 1] as number;
      refresh();
      if (solved) callbacks.onSolved();
    };

    /** Joue sur la case i : démarrer, étendre, ou revenir en arrière. Renvoie true si le tracé a changé. */
    const act = (i: number, quiet = false): boolean => {
      if (solved) return false;
      const r = stepPath(puzzle, path, i);
      message = quiet ? '' : r.message;
      if (r.changed) {
        path.splice(0, path.length, ...r.path);
        log.push(i);
      }
      commit(r.changed, true);
      if (!r.changed) refresh();
      return r.changed;
    };

    const undo = (): void => {
      if (solved || path.length === 0) return;
      message = '';
      path.pop();
      log.push(UNDO);
      commit(true, true);
      buttons[active]?.focus();
    };

    const reset = (): void => {
      if (path.length === 0) return;
      path.length = 0;
      log.push(RESET);
      message = '';
      solved = false;
      active = Math.max(0, puzzle.numbers.indexOf(1));
      callbacks.onState?.({ path: [], actions: [...log] } satisfies RespireState);
      refresh();
      buttons[active]?.focus();
    };

    const cellFromEvent = (x: number, y: number): number => {
      const el = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
      const b = el?.closest<HTMLElement>('.respire-cell');
      return b ? buttons.indexOf(b as HTMLButtonElement) : -1;
    };

    for (let i = 0; i < total; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn respire-cell';
      const links = {} as Record<'u' | 'r' | 'd' | 'l', HTMLSpanElement>;
      for (const d of ['u', 'r', 'd', 'l'] as const) {
        const s = document.createElement('span');
        s.className = `respire-link respire-link-${d}`;
        s.setAttribute('aria-hidden', 'true');
        s.hidden = true;
        links[d] = s;
        b.appendChild(s);
      }
      const v = puzzle.numbers[i] as number;
      if (v !== 0) {
        const num = document.createElement('span');
        num.className = 'respire-num';
        num.setAttribute('aria-hidden', 'true');
        num.textContent = String(v);
        b.appendChild(num);
      }
      const kind = kindAt(puzzle, i);
      if (kind === PAUSE || kind === TURN) {
        const mark = document.createElement('span');
        mark.className = `respire-kind respire-kind-${kind === PAUSE ? 'pause' : 'turn'}`;
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = kind === PAUSE ? '⏸' : '↱';
        b.appendChild(mark);
      }
      linkEls.push(links);
      // Souris et tactile : appui + glissement. Le clic natif ne sert qu'au clavier (detail 0).
      b.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button > 0) return;
        dragging = true;
        lastDragCell = i;
        active = i;
        act(i);
      });
      b.addEventListener('click', (e) => {
        if (e.detail !== 0) return;
        active = i;
        act(i);
        buttons[active]?.focus();
      });
      b.addEventListener('focus', () => {
        active = i;
        buttons.forEach((x, idx) => (x.tabIndex = idx === i ? 0 : -1));
      });
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' || e.key === 'Delete') {
          e.preventDefault();
          undo();
          return;
        }
        const r = Math.floor(i / n);
        const c = i % n;
        let t = -1;
        if (e.key === 'ArrowRight') t = c < n - 1 ? i + 1 : i;
        else if (e.key === 'ArrowLeft') t = c > 0 ? i - 1 : i;
        else if (e.key === 'ArrowDown') t = r < n - 1 ? i + n : i;
        else if (e.key === 'ArrowUp') t = r > 0 ? i - n : i;
        if (t < 0) return;
        e.preventDefault();
        if (t === i) return;
        // Depuis l'extrémité du tracé, les flèches prolongent (ou font reculer) le tracé.
        if (path.length > 0 && path[path.length - 1] === i && !solved) {
          if (act(t)) buttons[t]?.focus();
        } else {
          buttons[t]?.focus();
        }
      });
      buttons.push(b);
      if (i % n === 0) {
        const row = document.createElement('div');
        row.className = 'respire-row';
        row.setAttribute('role', 'row');
        grid.appendChild(row);
      }
      const cellEl = document.createElement('div');
      cellEl.className = 'respire-gridcell';
      cellEl.setAttribute('role', 'gridcell');
      cellEl.appendChild(b);
      grid.lastElementChild?.appendChild(cellEl);
    }

    grid.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const i = cellFromEvent(e.clientX, e.clientY);
      if (i < 0 || i === lastDragCell) return;
      lastDragCell = i;
      const head = path.length > 0 ? (path[path.length - 1] as number) : -1;
      // On ne suit que les cases voisines de l'extrémité ou déjà tracées (retour en arrière).
      if (path.includes(i) || (head >= 0 && neighbors(head, n).includes(i))) act(i, true);
    });
    const stopDrag = (): void => {
      dragging = false;
      lastDragCell = -1;
    };
    grid.addEventListener('pointerup', stopDrag);
    grid.addEventListener('pointercancel', stopDrag);
    grid.addEventListener('pointerleave', stopDrag);
    undoBtn.addEventListener('click', undo);
    resetBtn.addEventListener('click', reset);

    container.append(rule, grid, status, actions);
    refresh();
    // Un état repris déjà résolu : on le signale ; le socle ignore le doublon (recordSolvedDay est idempotent par jour).
    if (solved) callbacks.onSolved();
    return { destroy: () => container.replaceChildren() };
  },
};
