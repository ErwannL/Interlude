import { describe, expect, it } from 'vitest';
import { formatResult } from './result';
import { createProgressSession } from './session';
import { createMemoryStore, loadProgress, saveProgress } from './storage';

describe('formatResult (raté)', () => {
  it('affiche ✕ au lieu du temps, sans série', () => {
    expect(formatResult({ gameName: 'Sidequest', day: '2026-12-08', timeMs: 5000, streak: 4, failed: true })).toBe(
      'Interlude · Sidequest · 2026-12-08 · ✕',
    );
  });
});

describe('progression ratée', () => {
  it('sauvegarde et recharge failed', () => {
    const s = createMemoryStore();
    saveProgress('sidequest', '2026-12-08', { solved: false, failed: true, timeMs: 10, moves: 6 }, s);
    expect(loadProgress('sidequest', '2026-12-08', s)).toEqual({ solved: false, failed: true, timeMs: 10, moves: 6 });
  });
  it('lit les anciennes données sans failed', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:progress:g:d', JSON.stringify({ solved: true, timeMs: 1, moves: 2 }));
    expect(loadProgress('g', 'd', s)).toEqual({ solved: true, timeMs: 1, moves: 2 });
  });
  it('rejette un failed non booléen', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:progress:g:d', JSON.stringify({ solved: false, failed: 'oui', timeMs: 1, moves: 2 }));
    expect(loadProgress('g', 'd', s)).toBeNull();
  });
});

describe('solved et failed exclusifs', () => {
  it('parseProgress normalise : solved l’emporte', () => {
    const s = createMemoryStore();
    s.setItem('interlude:v1:progress:g:d', JSON.stringify({ solved: true, failed: true, timeMs: 1, moves: 2 }));
    expect(loadProgress('g', 'd', s)).toEqual({ solved: true, timeMs: 1, moves: 2 });
  });
  it('snapshot ne produit jamais les deux', () => {
    const a = createProgressSession();
    a.snapshot(1, 1, false, true);
    expect(a.snapshot(2, 1, true)).toEqual({ solved: true, timeMs: 2, moves: 1 });
    const b = createProgressSession({ solved: true, timeMs: 1, moves: 1 });
    expect(b.snapshot(2, 1, false, true)).toEqual({ solved: true, timeMs: 2, moves: 1 });
  });
});

describe('snapshot raté', () => {
  it('marque failed', () => {
    const s = createProgressSession();
    expect(s.snapshot(1000, 6, false, true)).toEqual({ solved: false, timeMs: 1000, moves: 6, failed: true });
  });
});
