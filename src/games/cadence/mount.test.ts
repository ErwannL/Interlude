// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRng } from '../../core/seed';
import { cadenceGame } from './index';
import { beatTimes, evaluateTaps } from './logic';

const puzzle = cadenceGame.generate(createRng(42));
const times = beatTimes(puzzle);

function setup(resume?: unknown, reduced = false) {
  window.matchMedia = ((q: string) => ({ matches: reduced && q.includes('reduce') })) as typeof window.matchMedia;
  const container = document.createElement('div');
  document.body.append(container);
  const cb = { onMove: vi.fn(), onSolved: vi.fn(), onFailed: vi.fn(), onState: vi.fn() };
  const instance = cadenceGame.mount(container, puzzle, cb, { resume });
  const pad = container.querySelector('.cadence-pad') as HTMLButtonElement;
  const tap = () => pad.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
  return { container, cb, instance, pad, tap };
}

const space = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));

beforeEach(() =>
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'],
  }),
);
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('mount Cadence', () => {
  it('parfait : tous les taps à l’heure → onSolved + état', () => {
    const { cb, tap } = setup();
    tap(); // démarre
    let now = 0;
    for (const b of times) {
      vi.advanceTimersByTime(b - now);
      now = b;
      tap();
    }
    vi.advanceTimersByTime(2000);
    expect(cb.onMove).toHaveBeenCalledTimes(times.length);
    expect(cb.onSolved).toHaveBeenCalledTimes(1);
    expect(cb.onFailed).not.toHaveBeenCalled();
    expect(cb.onState).toHaveBeenLastCalledWith({ outcome: 'solved', taps: times });
    // Le journal émis est ce que le serveur rejuge : même verdict que le jeu.
    expect(evaluateTaps(puzzle, times).passed).toBe(true);
  });

  it('aucun tap : onFailed', () => {
    const { cb, tap } = setup();
    tap();
    vi.advanceTimersByTime(60000);
    expect(cb.onFailed).toHaveBeenCalledTimes(1);
    expect(cb.onSolved).not.toHaveBeenCalled();
    expect(cb.onState).toHaveBeenLastCalledWith({ outcome: 'failed', taps: [] });
  });

  it('reprise : résolu → onSolved ; échoué → onFailed ; partielle → repart', () => {
    const a = setup({ outcome: 'solved' });
    expect(a.cb.onSolved).toHaveBeenCalledTimes(1);
    expect(a.pad.disabled).toBe(true);
    const b = setup({ outcome: 'failed' });
    expect(b.cb.onFailed).toHaveBeenCalledTimes(1);
    const c = setup({ foo: 1 });
    expect(c.cb.onSolved).not.toHaveBeenCalled();
    expect(c.cb.onFailed).not.toHaveBeenCalled();
    expect(c.pad.disabled).toBe(false);
  });

  it('Espace démarre et joue ; reduced-motion : indicateur statique', () => {
    const { container, cb } = setup(undefined, true);
    expect(container.querySelector('.cadence')?.classList.contains('is-static')).toBe(true);
    space();
    vi.advanceTimersByTime(times[0] as number);
    expect(container.querySelector('.cadence-static')?.textContent).toBe('●');
    space();
    expect(cb.onMove).toHaveBeenCalledTimes(1);
  });

  it('destroy : arrête tout, plus de callbacks, DOM vidé', () => {
    const { container, cb, instance, tap } = setup();
    tap();
    instance.destroy();
    vi.advanceTimersByTime(60000);
    space();
    expect(cb.onFailed).not.toHaveBeenCalled();
    expect(cb.onMove).not.toHaveBeenCalled();
    expect(container.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('mount Cadence, mode détendu', () => {
  it('annonce le mode, rythme ralenti : le tap au calendrier détendu réussit', () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q })) as typeof window.matchMedia;
    const container = document.createElement('div');
    document.body.append(container);
    const cb = { onMove: vi.fn(), onSolved: vi.fn(), onFailed: vi.fn(), onState: vi.fn() };
    cadenceGame.mount(container, puzzle, cb, { mode: 'relaxed' });
    expect(container.querySelector('.cadence p')?.textContent).toMatch(/Mode détendu.*ralenti.*pas classé/);
    const pad = container.querySelector('.cadence-pad') as HTMLButtonElement;
    const tap = () => pad.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    tap();
    const slow = beatTimes(puzzle, 1800, 2);
    let now = 0;
    for (const b of slow) {
      vi.advanceTimersByTime(b - now);
      now = b;
      tap();
    }
    vi.advanceTimersByTime(3000);
    expect(cb.onSolved).toHaveBeenCalledTimes(1);
    expect(evaluateTaps(puzzle, slow, 'relaxed').passed).toBe(true);
  });
});
