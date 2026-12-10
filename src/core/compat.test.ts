// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { audioContextCtor, hasOwn, requestNotificationPermission, supportsSelector, timeoutSignal } from './compat';

describe('hasOwn', () => {
  it('ne voit que les clés propres', () => {
    expect(hasOwn({ a: 1 }, 'a')).toBe(true);
    expect(hasOwn({ a: 1 }, 'toString')).toBe(false);
    expect(hasOwn(Object.create(null) as object, 'x')).toBe(false);
  });
});

describe('timeoutSignal', () => {
  it('utilise AbortSignal.timeout quand il existe', () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    expect(timeoutSignal(50)).toBeInstanceOf(AbortSignal);
    expect(spy).toHaveBeenCalledWith(50);
    spy.mockRestore();
  });
  it('se replie sur AbortController (Safari avant 16)', async () => {
    const original = AbortSignal.timeout;
    (AbortSignal as { timeout?: unknown }).timeout = undefined;
    try {
      const signal = timeoutSignal(10);
      expect(signal.aborted).toBe(false);
      await new Promise((r) => setTimeout(r, 40));
      expect(signal.aborted).toBe(true);
      expect((signal.reason as DOMException).name).toBe('TimeoutError');
    } finally {
      (AbortSignal as { timeout?: unknown }).timeout = original;
    }
  });
});

describe('audioContextCtor', () => {
  class Std {}
  class Webkit {}
  it('préfère AudioContext, sinon webkitAudioContext, sinon rien', () => {
    expect(audioContextCtor({ AudioContext: Std, webkitAudioContext: Webkit })).toBe(Std);
    expect(audioContextCtor({ webkitAudioContext: Webkit })).toBe(Webkit);
    expect(audioContextCtor({})).toBeUndefined();
  });
});

describe('supportsSelector', () => {
  it('interroge CSS.supports(selector(...)) et tolère son absence', () => {
    const supports = vi.fn(() => true);
    expect(supportsSelector(':has(*)', { CSS: { supports } })).toBe(true);
    expect(supports).toHaveBeenCalledWith('selector(:has(*))');
    expect(supportsSelector(':has(*)', {})).toBe(false);
    expect(supportsSelector(':has(*)', { CSS: { supports: () => { throw new Error('x'); } } })).toBe(false);
  });
});

describe('requestNotificationPermission', () => {
  it('accepte la promesse (navigateurs modernes)', async () => {
    await expect(requestNotificationPermission({ requestPermission: async () => 'granted' as const })).resolves.toBe('granted');
  });
  it('accepte le rappel (Safari avant 15.4, qui ne renvoie rien)', async () => {
    const api = { requestPermission: (cb?: (p: NotificationPermission) => void) => { cb?.('denied'); return undefined; } };
    await expect(requestNotificationPermission(api)).resolves.toBe('denied');
  });
  it('propage une exception', async () => {
    await expect(requestNotificationPermission({ requestPermission: () => { throw new Error('non'); } })).rejects.toThrow('non');
  });
});

/** Garde-fou : toute déclaration CSS avec color-mix() est précédée d'un repli, dans la même règle (ou d'un @supports). */
describe('CSS : replis pour color-mix', () => {
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.css')) files.push(p);
    }
  };
  walk(join(process.cwd(), 'src'));

  it.each(files)('%s', (file) => {
    const css = readFileSync(file, 'utf8');
    const lines = css.split('\n');
    lines.forEach((line, i) => {
      if (!line.includes('color-mix(')) return;
      // Hors des keyframes décoratifs et de l'ombre de victoire (commentés « Sans color-mix »), un repli doit exister.
      const window = lines.slice(Math.max(0, i - 4), i + 1).join('\n') + lines.slice(i, i + 1).join('');
      const decorative = /Sans color-mix|@keyframes|^\s*\d+% \{/m.test(window);
      const hasFallback = /repli sans color-mix|@supports not \(color: color-mix/.test(window);
      expect(decorative || hasFallback, `${file}:${i + 1} sans repli color-mix`).toBe(true);
    });
  });

  it("n'emploie plus :has() (Firefox avant 121)", () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/:has\(/);
  });
});
