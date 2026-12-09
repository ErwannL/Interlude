// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusGame } from './index';
import type { FocusPuzzle } from './logic';

const puzzle: FocusPuzzle = {
  cards: ['☕', '☕', '📎', '📎', '🗂️', '🗂️', '⏱️', '⏱️', '🎧', '🎧', '🌿', '🌿', '📌', '📌', '💡', '💡'],
};

function setup(resume?: unknown) {
  const container = document.createElement('div');
  document.body.append(container);
  const cb = { onMove: vi.fn(), onSolved: vi.fn(), onState: vi.fn() };
  const instance = focusGame.mount(container, puzzle, cb, { resume });
  const card = (n: number) =>
    container.querySelectorAll<HTMLButtonElement>('.focus-card')[n - 1] as HTMLButtonElement;
  return { container, cb, instance, card };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('mount Focus', () => {
  it('paire : onMove + onState, cartes visibles', () => {
    const { cb, card } = setup();
    expect(card(1).getAttribute('aria-label')).toBe('carte 1, cachée');
    card(1).click();
    expect(cb.onMove).not.toHaveBeenCalled();
    card(2).click();
    expect(cb.onMove).toHaveBeenCalledTimes(1);
    expect(cb.onState).toHaveBeenLastCalledWith({ matched: [0, 1], moves: 1, flips: [0, 1] });
    expect(card(1).getAttribute('aria-label')).toContain('☕');
  });

  it('échec : état sauvegardé, 3e carte bloquée, recachée après 800 ms', () => {
    const { cb, card } = setup();
    card(1).click();
    card(3).click();
    expect(cb.onState).toHaveBeenLastCalledWith({ matched: [], moves: 1, flips: [0, 2] });
    card(5).click();
    // le clic recache la paire sans retourner de 3e carte
    expect(card(5).getAttribute('aria-label')).toBe('carte 5, cachée');
    expect(card(1).getAttribute('aria-label')).toBe('carte 1, cachée');

    card(1).click();
    card(3).click();
    vi.advanceTimersByTime(799);
    expect(card(3).getAttribute('aria-label')).toContain('📎');
    card(5).click();
    expect(card(5).getAttribute('aria-label')).toBe('carte 5, cachée');
  });

  it('sans clic, la paire se recache après 800 ms', () => {
    const { card } = setup();
    card(1).click();
    card(3).click();
    vi.advanceTimersByTime(799);
    expect(card(3).getAttribute('aria-label')).toContain('📎');
    vi.advanceTimersByTime(1);
    expect(card(3).getAttribute('aria-label')).toBe('carte 3, cachée');
    expect(card(1).getAttribute('aria-label')).toBe('carte 1, cachée');
  });

  it('le délai est conservé avec prefers-reduced-motion', () => {
    window.matchMedia = ((q: string) => ({ matches: true, media: q })) as unknown as typeof window.matchMedia;
    const { card } = setup();
    card(1).click();
    card(3).click();
    expect(card(3).getAttribute('aria-label')).toContain('📎');
    vi.advanceTimersByTime(800);
    expect(card(3).getAttribute('aria-label')).toBe('carte 3, cachée');
  });

  it('onSolved à la dernière paire', () => {
    const { cb, card } = setup();
    for (let i = 1; i <= 16; i += 2) {
      card(i).click();
      card(i + 1).click();
    }
    expect(cb.onMove).toHaveBeenCalledTimes(8);
    expect(cb.onSolved).toHaveBeenCalledTimes(1);
  });

  it('reprise depuis un état', () => {
    const { cb, card } = setup({ flips: [0, 1] });
    expect(card(1).getAttribute('aria-label')).toBe('carte 1, ☕, trouvée');
    card(3).click();
    card(4).click();
    expect(cb.onState).toHaveBeenLastCalledWith({ matched: [0, 1, 2, 3], moves: 2, flips: [0, 1, 2, 3] });
  });

  it('destroy vide le conteneur', () => {
    const { container, instance } = setup();
    instance.destroy();
    expect(container.children).toHaveLength(0);
  });
});
