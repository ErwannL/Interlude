import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1] as string] = m[2] as string;
  return out;
}
// Sombre = bloc :root de base (thème par défaut) ; clair = bloc :root[data-theme='light'] posé par-dessus.
const lightBlock = /:root\[data-theme='light'\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const lightMedia = /@media \(prefers-color-scheme: light\)\s*\{\s*:root:not\(\[data-theme='dark'\]\)\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const dark = tokens(/:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '');
const light = { ...dark, ...tokens(lightBlock) };

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (c[0] as number) + 0.7152 * (c[1] as number) + 0.0722 * (c[2] as number);
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// [premier plan, arrière-plan, seuil] : 4.5 texte, 3 composants graphiques / bordures.
const MOUVEMENTS = ['pausa', 'respire', 'entracte', 'sidequest', 'sprint', 'relais', 'focus', 'cadence', 'passerelles', 'esquisse'];
const PAIRS: [string, string, number][] = [
  ['fg', 'bg', 4.5],
  ['fg', 'card', 4.5],
  ['fg', 'raise', 4.5],
  ['muted', 'bg', 4.5],
  ['muted', 'card', 4.5],
  ['muted', 'raise', 4.5],
  ['accent', 'bg', 4.5],
  ['accent', 'card', 4.5],
  ['accent', 'raise', 4.5],
  ['brass', 'bg', 4.5],
  ['brass', 'card', 4.5],
  ['accent-fg', 'accent', 4.5],
  ['ok', 'bg', 4.5],
  ['ok', 'card', 4.5],
  ['ok', 'raise', 4.5],
  ['danger', 'bg', 4.5],
  ['danger', 'card', 4.5],
  ['fg', 'danger-bg', 4.5],
  ['danger', 'danger-bg', 3],
  ['border', 'bg', 3],
  ['border', 'card', 3],
  ['border', 'raise', 3],
  // Chaque mouvement : accent lisible sur les surfaces, et texte sur fond d'accent (boutons du jeu).
  ...MOUVEMENTS.flatMap((m): [string, string, number][] => [
    [`mv-${m}`, 'bg', 4.5],
    [`mv-${m}`, 'card', 4.5],
    ['mv-fg', `mv-${m}`, 4.5],
  ]),
];

describe('thème clair : bloc de l’attribut et bloc prefers-color-scheme identiques', () => {
  it('mêmes jetons', () => {
    expect(tokens(lightMedia)).toEqual(tokens(lightBlock));
  });
  it('sombre par défaut', () => {
    expect(css).toMatch(/color-scheme: dark;/);
  });
});

describe.each([
  ['clair', light],
  ['sombre', dark],
])('contraste WCAG AA (%s)', (_name, t) => {
  it.each(PAIRS)('%s sur %s >= %d', (fg, bg, min) => {
    const a = t[fg];
    const b = t[bg];
    expect(a, fg).toBeDefined();
    expect(b, bg).toBeDefined();
    expect(contrast(a as string, b as string)).toBeGreaterThanOrEqual(min);
  });
});
