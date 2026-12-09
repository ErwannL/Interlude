/**
 * Coups dérivés du journal : pour chaque jeu dont le score dépend d'un compte, le serveur rejoue le journal envoyé par
 * le client contre le puzzle du jour. Un compte falsifié (paramètre `clientMoves`) est ignoré, un journal faux ou trop
 * gros est refusé.
 */
import { describe, expect, it } from 'vitest';
import { puzzleFor, verifySolution } from '../src/verify.js';
import { solutionFor } from './solvers.js';
import type { GameId } from '../src/games.js';
import { COLUMNS, MAX_PLACEMENTS } from '../../src/games/sprint/logic.js';
import { MAX_FLIPS } from '../../src/games/focus/logic.js';
import { MAX_CLICKS as PAUSA_MAX } from '../../src/games/pausa/logic.js';
import { MAX_CLICKS as ESQUISSE_MAX } from '../../src/games/esquisse/logic.js';
import { MAX_CLICKS as ENTRACTE_MAX } from '../../src/games/entracte/logic.js';
import { MAX_ACTIONS, RESET, UNDO } from '../../src/games/respire/logic.js';
import { MAX_ACTIONS as PASSERELLES_MAX, RESET as PASSERELLES_RESET, crossingsOf, edgesOf } from '../../src/games/passerelles/logic.js';
import type { PasserellesPuzzle } from '../../src/games/passerelles/logic.js';
import type { RespirePuzzle } from '../../src/games/respire/logic.js';
import type { FocusPuzzle } from '../../src/games/focus/logic.js';

const DAY = '2026-12-09';
const good = (g: GameId) => solutionFor(g, puzzleFor(g, DAY)) as Record<string, unknown[]>;
const check = (g: GameId, s: unknown, forged = 1) => verifySolution(g, DAY, s, forged);

describe('coups dérivés du journal : journal valide accepté, compte du client ignoré', () => {
  it.each([
    ['entracte', 'clicks'],
    ['pausa', 'clicks'],
    ['esquisse', 'clicks'],
    ['respire', 'actions'],
    ['passerelles', 'actions'],
  ] as const)('%s : coups = longueur du journal', (g, key) => {
    const s = good(g);
    for (const forged of [0, 1, 99_999]) expect(check(g, s, forged)?.moves).toBe(s[key]?.length);
  });

  it('passerelles : action sans effet, reset utile, croisement, action après la résolution, liaison inconnue', () => {
    const { actions } = good('passerelles') as { actions: number[] };
    const p = puzzleFor('passerelles', DAY) as PasserellesPuzzle;
    expect(check('passerelles', { actions: [...actions, actions[0] as number] })).toBeNull(); // après la résolution
    expect(check('passerelles', { actions: [PASSERELLES_RESET, ...actions] })).toBeNull(); // reset à vide
    expect(check('passerelles', { actions: [edgesOf(p).length, ...actions] })).toBeNull(); // liaison inconnue
    expect(check('passerelles', { actions: [-2, ...actions] })).toBeNull();
    expect(check('passerelles', { actions: [actions[0] as number, PASSERELLES_RESET, ...actions] })?.moves).toBe(actions.length + 1);
    // Un tour complet 0 -> 1 -> 2 -> 0 sur une liaison : 3 coups de plus, même plan final.
    const k = actions[0] as number;
    expect(check('passerelles', { actions: [k, k, k, ...actions] })?.moves).toBe(actions.length + 3);
    // Poser un pont qui en croise un autre est refusé.
    const cross = crossingsOf(p);
    const a = cross.findIndex((c) => c.length > 0);
    if (a >= 0) expect(check('passerelles', { actions: [a, cross[a]![0] as number, ...actions] })).toBeNull();
  });

  it('focus : coups = paires retournées (2 retournements), mauvaises paires comprises', () => {
    const { flips } = good('focus') as { flips: number[] };
    expect(check('focus', { flips }, 1)?.moves).toBe(8);
    const cards = (puzzleFor('focus', DAY) as FocusPuzzle).cards;
    const a = flips[0] as number; // une carte de la première paire
    const other = cards.findIndex((c, i) => c !== cards[a] && !flips.slice(0, 2).includes(i));
    // Un essai raté (a, other) intercalé avant le jeu parfait : +1 coup, calculé par le serveur.
    const withMiss = [a, other, ...flips];
    expect(check('focus', { flips: withMiss }, 1)?.moves).toBe(9);
  });

  it('sprint : coups = rangements tentés, pénalité = 5 s par erreur', () => {
    const { log } = good('sprint') as { log: [number, number][] };
    const [id, col] = log[0] as [number, number];
    const v = check('sprint', { log: [[id, (col + 1) % COLUMNS.length], [id, (col + 2) % COLUMNS.length], ...log] }, 1);
    expect(v).toMatchObject({ moves: log.length + 2, penaltyMs: 10_000 });
    expect(check('sprint', { log }, 99)).toMatchObject({ moves: log.length, penaltyMs: 0 });
  });

  it('sidequest, relais, cadence : coups = essais, étapes, taps (déjà dérivés)', () => {
    const sq = { guesses: good('sidequest')['guesses'] };
    expect(check('sidequest', sq, 99)?.moves).toBe(1);
    const chain = good('relais')['chain'] as string[];
    expect(check('relais', { chain }, 1)?.moves).toBe(chain.length - 1);
    const taps = good('cadence')['taps'] as number[];
    expect(check('cadence', { outcome: 'solved', taps }, 1)?.moves).toBe(taps.length);
  });
});

describe('coups dérivés du journal : journal truqué refusé', () => {
  it('pausa et entracte : clic hors grille, clic après la résolution, état sans journal', () => {
    for (const g of ['pausa', 'entracte', 'esquisse'] as const) {
      const { clicks } = good(g) as { clicks: number[] };
      expect(check(g, { clicks: [...clicks, 0] }), g).toBeNull();
      expect(check(g, { clicks: [...clicks.slice(0, -1), 400] }), g).toBeNull();
      expect(check(g, { clicks: [...clicks.slice(0, -1), -1] }), g).toBeNull();
      expect(check(g, { clicks: clicks.slice(0, -1) }), g).toBeNull();
      expect(check(g, { marks: [] }), g).toBeNull();
      expect(check(g, [0, 1]), g).toBeNull();
    }
  });

  it('respire : action sans effet, annuler à vide, reset utile, action après la résolution', () => {
    const { actions } = good('respire') as { actions: number[] };
    const p = puzzleFor('respire', DAY) as RespirePuzzle;
    const start = actions[0] as number;
    expect(check('respire', { actions: [...actions, 0] })).toBeNull(); // après la résolution
    expect(check('respire', { actions: [UNDO, ...actions] })).toBeNull(); // annuler à vide
    expect(check('respire', { actions: [RESET, ...actions] })).toBeNull(); // reset à vide
    expect(check('respire', { actions: [start, start, ...actions.slice(1)] })).toBeNull(); // extrémité : sans effet
    const wrongStart = p.numbers.findIndex((v) => v !== 1);
    expect(check('respire', { actions: [wrongStart, ...actions] })).toBeNull();
    // Annuler puis rejouer un pas, et un reset en cours de route, comptent comme des coups (le reset non).
    const detour = [start, UNDO, ...actions];
    expect(check('respire', { actions: detour })?.moves).toBe(actions.length + 2);
    expect(check('respire', { actions: [start, RESET, ...actions] })?.moves).toBe(actions.length + 1);
  });

  it('focus : retournement impossible (déjà trouvée, hors grille), partie inachevée', () => {
    const { flips } = good('focus') as { flips: number[] };
    expect(check('focus', { flips: [...flips, 0] })).toBeNull();
    expect(check('focus', { flips: [flips[0], flips[0], ...flips.slice(1)] })).toBeNull();
    expect(check('focus', { flips: [...flips.slice(0, -2)] })).toBeNull();
    expect(check('focus', { flips: [...flips.slice(0, -1), 16] })).toBeNull();
    expect(check('focus', { matched: [], moves: 8 })).toBeNull();
  });

  it('sprint : état déclaratif sans journal refusé', () => {
    expect(check('sprint', { placed: [1, 2], errors: 0 })).toBeNull();
  });
});

describe('coups dérivés du journal : journal trop gros refusé', () => {
  it('chaque journal est borné', () => {
    const big = (n: number, v = 0) => new Array<number>(n).fill(v);
    expect(check('focus', { flips: big(MAX_FLIPS + 1) })).toBeNull();
    expect(check('sprint', { log: new Array(MAX_PLACEMENTS + 1).fill([0, 0]) })).toBeNull();
    expect(check('pausa', { clicks: big(PAUSA_MAX + 1) })).toBeNull();
    expect(check('entracte', { clicks: big(ENTRACTE_MAX + 1) })).toBeNull();
    expect(check('esquisse', { clicks: big(ESQUISSE_MAX + 1) })).toBeNull();
    expect(check('respire', { actions: big(MAX_ACTIONS + 1) })).toBeNull();
    expect(check('passerelles', { actions: big(PASSERELLES_MAX + 1) })).toBeNull();
    expect(check('sidequest', { guesses: big(7).map(() => 'ABORD') })).toBeNull();
    expect(check('relais', { chain: big(61).map(() => 'PAIN') })).toBeNull();
    expect(check('cadence', { outcome: 'solved', taps: big(301) })).toBeNull();
  });

  it('un journal délayé au-delà de la borne est refusé même précédant une partie valide', () => {
    const { flips } = good('focus') as { flips: number[] };
    expect(check('focus', { flips })).not.toBeNull();
    const pad = alternate(MAX_FLIPS, 0, 1);
    expect(check('focus', { flips: [...pad, ...flips] })).toBeNull();
  });
});

/** Journal long en alternant deux cartes. */
function alternate(n: number, a: number, b: number): number[] {
  return Array.from({ length: n }, (_, i) => (i % 2 === 0 ? a : b));
}
