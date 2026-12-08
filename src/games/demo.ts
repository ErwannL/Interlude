import type { GameDefinition } from '../core/game';
import { generate, type DemoPuzzle } from './demo-logic';

export type { DemoPuzzle } from './demo-logic';

/** Jeu trivial servant de gabarit et de support aux tests e2e. */
export const demoGame: GameDefinition<DemoPuzzle> = {
  id: 'demo',
  name: 'Demo',
  icon: '🎲',
  generate,
  solve: (puzzle) => (puzzle.target >= 1 && puzzle.target <= 9 ? 1 : 0),
  mount(container, puzzle, callbacks) {
    const hint = document.createElement('p');
    hint.textContent = 'Trouvez le nombre caché entre 1 et 9.';
    const grid = document.createElement('div');
    grid.className = 'demo-grid';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');

    for (let n = 1; n <= 9; n++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn demo-cell';
      b.textContent = String(n);
      b.addEventListener('click', () => {
        callbacks.onMove();
        if (n === puzzle.target) {
          callbacks.onState?.({ guess: n });
          status.textContent = 'Bravo !';
          grid.querySelectorAll('button').forEach((x) => (x.disabled = true));
          callbacks.onSolved();
        } else {
          status.textContent = n < puzzle.target ? 'Plus grand.' : 'Plus petit.';
        }
      });
      grid.appendChild(b);
    }
    container.append(hint, grid, status);
    return { destroy: () => container.replaceChildren() };
  },
};
