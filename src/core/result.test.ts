import { describe, expect, it, vi } from 'vitest';
import { copyText, formatResult } from './result';

describe('formatResult', () => {
  it('produit le texte partageable', () => {
    expect(formatResult({ gameName: 'Pausa', day: '2026-12-08', timeMs: 102_000, streak: 3 })).toBe(
      'Interlude · Pausa · 2026-12-08 · 1:42 · 🔥3',
    );
  });
  it('omet la série si elle est nulle ou absente', () => {
    const base = { gameName: 'Pausa', day: '2026-12-08', timeMs: 5000 };
    expect(formatResult(base)).toBe('Interlude · Pausa · 2026-12-08 · 0:05');
    expect(formatResult({ ...base, streak: 0 })).toBe('Interlude · Pausa · 2026-12-08 · 0:05');
  });
});

describe('copyText', () => {
  it('utilise l’API Clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await copyText('x', { writeText }, undefined)).toBe('clipboard');
    expect(writeText).toHaveBeenCalledWith('x');
  });
  it('se replie sur execCommand si Clipboard échoue', async () => {
    const area = { value: '', style: {}, setAttribute: vi.fn(), select: vi.fn(), remove: vi.fn() };
    const doc = {
      body: { appendChild: vi.fn() },
      createElement: vi.fn(() => area),
      execCommand: vi.fn(() => true),
    } as unknown as Document;
    const writeText = vi.fn().mockRejectedValue(new Error('refusé'));
    expect(await copyText('x', { writeText }, doc)).toBe('execCommand');
    expect(area.value).toBe('x');
    expect(area.remove).toHaveBeenCalled();
  });
  it('renvoie failed sans aucun moyen de copie', async () => {
    expect(await copyText('x', undefined, undefined)).toBe('failed');
  });
});

describe('résultat en mode détendu', () => {
  it('le texte partagé le signale', () => {
    expect(formatResult({ gameName: 'Sprint', day: '2026-12-09', timeMs: 61_000, streak: 2, relaxed: true })).toBe('Interlude · Sprint · 2026-12-09 · 1:01 · détendu · 🔥2');
    expect(formatResult({ gameName: 'Cadence', day: '2026-12-09', timeMs: 0, failed: true, relaxed: true })).toBe('Interlude · Cadence · 2026-12-09 · ✕ · détendu');
  });
});
