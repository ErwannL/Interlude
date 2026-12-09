// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusPieceId, meter, piece, settle, withPieces } from './pieces';
import { SYMBOLS } from '../games/focus/logic';

describe('pièces dessinées', () => {
  it('piece : un SVG décoratif, sans attribut style (la CSP les refuse)', () => {
    const p = piece('quarter');
    expect(p.getAttribute('aria-hidden')).toBe('true');
    expect(p.querySelector('svg')).not.toBeNull();
    expect(p.innerHTML).not.toContain('style=');
    expect(piece('inconnue').querySelector('circle')).not.toBeNull();
  });

  it('chaque symbole de Focus a sa pièce dessinée', () => {
    for (const s of SYMBOLS) {
      const id = focusPieceId(s);
      expect(id, s).not.toBeNull();
      expect(piece(id as string).querySelector('path, circle, ellipse, rect')).not.toBeNull();
    }
    expect(focusPieceId('?')).toBeNull();
  });

  it('withPieces : les glyphes cités dans une règle deviennent des pièces, le reste reste du texte', () => {
    const el = document.createElement('p');
    withPieces(el, 'Des ♩ et des ♪, un pupitre 🎼, une pause ⏸ et un virage ↱.');
    expect(el.querySelectorAll('.pc-inline')).toHaveLength(5);
    expect(el.textContent).toBe('Des  et des , un pupitre , une pause  et un virage .');
    expect(el.querySelector('.pc-stand')?.getAttribute('data-glyph')).toBe('🎼');
  });

  it('meter : cinq segments, autant de pleins que demandé', () => {
    const m = meter(3);
    expect(m.querySelectorAll('rect')).toHaveLength(5);
    expect(m.querySelectorAll('rect:not([fill-opacity])')).toHaveLength(3);
  });
});

describe('settle', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (reduce: boolean): void => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce') }));
  };

  it('pose la classe puis la retire à la fin de l’animation', () => {
    stub(false);
    const el = document.createElement('div');
    settle(el);
    expect(el.classList.contains('settle')).toBe(true);
    el.dispatchEvent(new Event('animationend'));
    expect(el.classList.contains('settle')).toBe(false);
  });

  it('ne fait rien avec prefers-reduced-motion, ni sans élément', () => {
    stub(true);
    const el = document.createElement('div');
    settle(el);
    settle(null);
    expect(el.classList.contains('settle')).toBe(false);
  });
});
