// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createProgressSession } from '../../core/session';
import { sidequestGame } from './index';
import { MAX_TRIES } from './logic';

const FAILS = ['ECOLE', 'VILLE', 'ROUTE', 'PLAGE', 'LIVRE', 'NUAGE', 'MERCI', 'ZEBRE'];

function setup(target: string, resume?: unknown) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const calls = { move: 0, solved: 0, failed: 0, states: [] as unknown[] };
  sidequestGame.mount(
    root,
    { target },
    {
      onMove: () => calls.move++,
      onSolved: () => calls.solved++,
      onFailed: () => calls.failed++,
      onState: (s) => calls.states.push(s),
    },
    resume === undefined ? undefined : { resume },
  );
  const input = root.querySelector<HTMLInputElement>('.sq-input') as HTMLInputElement;
  const msg = root.querySelector('.sq-msg') as HTMLElement;
  const guess = (w: string): void => {
    input.value = w;
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
  };
  return { root, calls, input, msg, guess };
}

describe('session : failed collant', () => {
  it('un snapshot ultérieur ne réécrit pas failed', () => {
    const s = createProgressSession();
    s.setState({ guesses: ['TABLE'] });
    expect(s.snapshot(10, 6, false, true)).toEqual({ solved: false, failed: true, timeMs: 10, moves: 6 });
    expect(s.snapshot(20, 6)).toEqual({ solved: false, failed: true, timeMs: 20, moves: 6 });
  });
  it('failed est conservé à la reprise d’une progression ratée', () => {
    const s = createProgressSession({ solved: false, failed: true, timeMs: 5, moves: 6 });
    expect(s.snapshot(9, 6).failed).toBe(true);
  });
  it('solved reste collant et sans failed', () => {
    const s = createProgressSession();
    s.snapshot(1, 1, true);
    expect(s.snapshot(2, 1)).toEqual({ solved: true, timeMs: 2, moves: 1 });
  });
});

describe('sidequest mount', () => {
  it('essai valide : onMove et onState, mot inconnu refusé sans appel', () => {
    const t = setup('TABLE');
    t.guess('ZZZZZ');
    expect(t.calls.move).toBe(0);
    expect(t.msg.textContent).toContain('pas dans la liste');
    t.guess('ecole');
    expect(t.calls.move).toBe(1);
    expect(t.calls.states).toEqual([{ guesses: ['ECOLE'] }]);
    expect(t.root.querySelectorAll('.sq-history > li:not(.sq-empty)')).toHaveLength(1);
    // pas de lettres colorées : une température et une direction
    expect(t.root.querySelector('.sq-temp .sq-name')?.textContent).toMatch(/brûlant|chaud|tiède|froid|glacial/);
    expect(t.root.querySelector('.sq-dir')?.textContent).toMatch(/après|avant/);
    expect(t.root.querySelector('.sq-bounds')?.textContent).toContain('ECOLE');
    expect(t.root.querySelector('.sq-history .sq-sr')?.textContent).toContain('Température');
    expect(t.calls.solved).toBe(0);
    expect(t.calls.failed).toBe(0);
  });

  it('victoire : onSolved une fois, pas onFailed', () => {
    const t = setup('TABLE');
    t.guess('TABLE');
    expect(t.calls.solved).toBe(1);
    expect(t.calls.failed).toBe(0);
    expect(t.input.disabled).toBe(true);
    t.guess('ECOLE');
    expect(t.calls.move).toBe(1);
  });

  it('essais épuisés : onFailed, mot révélé, pas onSolved', () => {
    const t = setup('TABLE');
    for (const w of FAILS) t.guess(w);
    expect(t.calls.move).toBe(MAX_TRIES);
    expect(t.calls.failed).toBe(1);
    expect(t.calls.solved).toBe(0);
    expect(t.msg.textContent).toContain('TABLE');
    expect(t.input.disabled).toBe(true);
  });

  it('reprise depuis un état', () => {
    const t = setup('TABLE', { guesses: ['ECOLE', 'VILLE'] });
    expect(t.root.querySelectorAll('.sq-history > li:not(.sq-empty)')).toHaveLength(2);
    expect(t.calls.solved + t.calls.failed + t.calls.move).toBe(0);
    t.guess('TABLE');
    expect(t.calls.solved).toBe(1);
    expect(t.calls.move).toBe(1);
  });

  it('reprise d’une victoire : onSolved notifié', () => {
    const t = setup('TABLE', { guesses: ['ECOLE', 'TABLE'] });
    expect(t.calls.solved).toBe(1);
    expect(t.calls.failed).toBe(0);
    expect(t.input.disabled).toBe(true);
  });

  it('reprise d’essais épuisés : onFailed notifié', () => {
    const t = setup('TABLE', { guesses: FAILS });
    expect(t.calls.failed).toBe(1);
    expect(t.calls.solved).toBe(0);
    expect(t.msg.textContent).toContain('TABLE');
  });

  it('reprise avec un état invalide : ignoré', () => {
    const t = setup('TABLE', { guesses: ['ZZZZZ', 42] });
    expect(t.root.querySelectorAll('.sq-history > li:not(.sq-empty)')).toHaveLength(0);
  });
});
