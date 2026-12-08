import { describe, expect, it } from 'vitest';
import { createProgressSession } from './session';

describe('createProgressSession', () => {
  it('conserve l’état émis lors des sauvegardes sans état (pause, retour accueil)', () => {
    const s = createProgressSession();
    s.setState({ grid: [1, 2] });
    expect(s.snapshot(1000, 3).state).toEqual({ grid: [1, 2] });
    expect(s.snapshot(2000, 4).state).toEqual({ grid: [1, 2] });
  });
  it('repart de l’état sauvegardé précédemment', () => {
    const s = createProgressSession({ solved: false, timeMs: 5, moves: 1, state: 'x' });
    expect(s.snapshot(10, 1).state).toBe('x');
  });
  it('n’ajoute pas d’état quand il n’y en a pas, ni une fois résolu', () => {
    const s = createProgressSession();
    expect(s.snapshot(1, 0)).toEqual({ solved: false, timeMs: 1, moves: 0 });
    s.setState('y');
    expect(s.snapshot(1, 0, true)).toEqual({ solved: true, timeMs: 1, moves: 0 });
  });
});
