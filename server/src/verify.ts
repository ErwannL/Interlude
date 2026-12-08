/**
 * Vérification serveur d'une solution : le puzzle du jour est régénéré depuis la même graine que dans le navigateur
 * (modules purs de src/, sans DOM), puis l'état final envoyé par le client est rejugé avec les mêmes règles.
 * Le serveur ne croit jamais le temps du client : voir `minSolveMs` (plancher de plausibilité) et app.ts (temps mesuré).
 */
import { z } from 'zod';
import { createRng, dailySeed } from '../../src/core/seed.js';
import { END_GRACE, beatTimes, evaluateTaps, generate as generateCadence } from '../../src/games/cadence/logic.js';
import { generate as generateDemo } from '../../src/games/demo-logic.js';
import { generate as generateEntracte, isSolved as entracteSolved } from '../../src/games/entracte/logic.js';
import { generate as generateFocus, PAIRS } from '../../src/games/focus/logic.js';
import { generate as generatePausa, isSolved as pausaSolved } from '../../src/games/pausa/logic.js';
import { generate as generateRelais, validateStep } from '../../src/games/relais/logic.js';
import { generate as generateRespire, isSolved as respireSolved } from '../../src/games/respire/logic.js';
import { MAX_TRIES, WORD_LENGTH, generate as generateSidequest } from '../../src/games/sidequest/logic.js';
import { isAccepted } from '../../src/games/sidequest/words.js';
import { PENALTY_SECONDS, generate as generateSprint } from '../../src/games/sprint/logic.js';
import { MAX_MOVES } from './games.js';
import type { GameId } from './games.js';

/**
 * Plancher de plausibilité, en ms : un résultat « résolu » dont le temps mesuré par le serveur (soumission - démarrage)
 * est inférieur est refusé (422 too_fast). Il écarte les robots qui lancent le solveur public ; il ne prouve pas qu'un
 * humain a joué (voir README, « Classement vérifié »). Pour certains jeux le plancher dépend de la partie (voir `minSolveMs`).
 */
export const MIN_SOLVE_MS: Readonly<Record<GameId, number>> = {
  // Jeu gabarit : un clic suffit, aucun plancher (sert aux tests e2e).
  demo: 0,
  entracte: 10_000,
  pausa: 8_000,
  respire: 6_000,
  // 4 s par essai saisi.
  sidequest: 4_000,
  // 3 s par mot de la chaîne.
  relais: 3_000,
  focus: 6_000,
  // 1 s par carte à ranger.
  sprint: 1_000,
  // Au moins la durée de la séquence (voir `minSolveMs`).
  cadence: 10_000,
};

export interface Verified {
  /** Coups retenus pour le classement (dérivés de l'état quand c'est possible, sinon bornés). */
  moves: number;
  /** Pénalité de temps appliquée par le serveur, en ms. */
  penaltyMs: number;
  /** Temps minimal plausible (ms) pour cette partie. */
  minMs: number;
}

// --- Puzzle du jour (mis en cache : la génération peut coûter plusieurs centaines de ms) -----------

const GENERATORS: Readonly<Record<GameId, (rng: ReturnType<typeof createRng>) => unknown>> = {
  demo: generateDemo,
  entracte: (rng) => generateEntracte(rng),
  pausa: (rng) => generatePausa(rng),
  respire: (rng) => generateRespire(rng),
  sidequest: generateSidequest,
  relais: generateRelais,
  focus: generateFocus,
  sprint: generateSprint,
  cadence: generateCadence,
};

const CACHE_MAX = 64;
const cache = new Map<string, unknown>();

export function puzzleFor(gameId: GameId, date: string): unknown {
  const key = `${gameId}:${date}`;
  if (cache.has(key)) return cache.get(key);
  const puzzle = GENERATORS[gameId](createRng(dailySeed(gameId, date)));
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(key, puzzle);
  return puzzle;
}

// --- Schémas des états finaux (identiques à ce que chaque jeu émet via onState) ---------------------

const int = z.number().int();
const SCHEMAS = {
  demo: z.object({ guess: int }),
  entracte: z.array(int.min(-1).max(1)).max(400),
  pausa: z.object({ marks: z.array(int.min(0).max(2)).max(400) }),
  respire: z.object({ path: z.array(int.min(0).max(999)).max(400) }),
  sidequest: z.object({ guesses: z.array(z.string().max(16)).min(1).max(MAX_TRIES) }),
  relais: z.object({ chain: z.array(z.string().max(8)).min(2).max(60) }),
  focus: z.object({ matched: z.array(int.min(0).max(63)).max(64), moves: int.min(0).max(MAX_MOVES) }),
  sprint: z.object({ placed: z.array(int.min(0).max(999)).max(100), errors: int.min(0).max(1000) }),
  cadence: z.object({ outcome: z.enum(['solved', 'failed']), taps: z.array(z.number().finite().min(0).max(120_000)).max(300) }),
} as const satisfies Record<GameId, z.ZodType>;

const clamp = (v: number, min: number): number => Math.min(MAX_MOVES, Math.max(min, v));

/**
 * Vérifie l'état final `solution` pour le puzzle `(gameId, date)`. Renvoie null si l'état n'est pas une solution.
 * `clientMoves` n'est utilisé que pour les jeux dont les coups ne se déduisent pas de l'état (il est alors borné par un plancher).
 */
export function verifySolution(gameId: GameId, date: string, solution: unknown, clientMoves: number): Verified | null {
  const parsed = SCHEMAS[gameId].safeParse(solution);
  if (!parsed.success) return null;
  const data: unknown = parsed.data;
  const puzzle = puzzleFor(gameId, date);
  const base = MIN_SOLVE_MS[gameId];

  switch (gameId) {
    case 'demo': {
      const p = puzzle as ReturnType<typeof generateDemo>;
      const { guess } = data as z.infer<typeof SCHEMAS.demo>;
      return guess === p.target ? { moves: clamp(clientMoves, 1), penaltyMs: 0, minMs: base } : null;
    }
    case 'entracte': {
      const p = puzzle as ReturnType<typeof generateEntracte>;
      const cells = data as z.infer<typeof SCHEMAS.entracte>;
      if (cells.length !== p.cells.length) return null;
      if (p.cells.some((given, i) => given !== -1 && given !== cells[i])) return null;
      if (!entracteSolved(cells as Parameters<typeof entracteSolved>[0], p.size)) return null;
      const empty = p.cells.filter((c) => c === -1).length;
      return { moves: clamp(clientMoves, empty), penaltyMs: 0, minMs: base };
    }
    case 'pausa': {
      const p = puzzle as ReturnType<typeof generatePausa>;
      const { marks } = data as z.infer<typeof SCHEMAS.pausa>;
      if (marks.length !== p.size * p.size) return null;
      const pieces = marks.flatMap((m, i) => (m === 2 ? [i] : []));
      if (!pausaSolved(p, pieces)) return null;
      // Chaque pièce demande deux clics (vide -> croix -> pièce).
      return { moves: clamp(clientMoves, 2 * p.size), penaltyMs: 0, minMs: base };
    }
    case 'respire': {
      const p = puzzle as ReturnType<typeof generateRespire>;
      const { path } = data as z.infer<typeof SCHEMAS.respire>;
      if (!respireSolved(p, path)) return null;
      return { moves: clamp(clientMoves, 1), penaltyMs: 0, minMs: base };
    }
    case 'sidequest': {
      const p = puzzle as ReturnType<typeof generateSidequest>;
      const { guesses } = data as z.infer<typeof SCHEMAS.sidequest>;
      const last = guesses.length - 1;
      const valid = guesses.every(
        (g, i) => g.length === WORD_LENGTH && isAccepted(g) && (i === last ? g === p.target : g !== p.target),
      );
      return valid ? { moves: guesses.length, penaltyMs: 0, minMs: base * guesses.length } : null;
    }
    case 'relais': {
      const p = puzzle as ReturnType<typeof generateRelais>;
      const { chain } = data as z.infer<typeof SCHEMAS.relais>;
      const last = chain.length - 1;
      if (chain[0] !== p.start || chain[last] !== p.end) return null;
      for (let i = 1; i <= last; i++) {
        if (validateStep(chain[i - 1] as string, chain[i] as string) !== null) return null;
        if (i < last && chain[i] === p.end) return null;
      }
      return { moves: last, penaltyMs: 0, minMs: base * last };
    }
    case 'focus': {
      const p = puzzle as ReturnType<typeof generateFocus>;
      const { matched, moves } = data as z.infer<typeof SCHEMAS.focus>;
      const total = p.cards.length;
      if (matched.length !== total || new Set(matched).size !== total || matched.some((i) => i >= total)) return null;
      for (let k = 0; k < matched.length; k += 2) {
        if (p.cards[matched[k] as number] !== p.cards[matched[k + 1] as number]) return null;
      }
      return { moves: clamp(moves, PAIRS), penaltyMs: 0, minMs: base };
    }
    case 'sprint': {
      const p = puzzle as ReturnType<typeof generateSprint>;
      const { placed, errors } = data as z.infer<typeof SCHEMAS.sprint>;
      const ids = new Set(p.cards.map((c) => c.id));
      if (placed.length !== ids.size || new Set(placed).size !== ids.size || placed.some((id) => !ids.has(id))) return null;
      return {
        moves: placed.length + errors,
        penaltyMs: errors * PENALTY_SECONDS * 1000,
        minMs: base * placed.length,
      };
    }
    case 'cadence': {
      const p = puzzle as ReturnType<typeof generateCadence>;
      const { outcome, taps } = data as z.infer<typeof SCHEMAS.cadence>;
      if (outcome !== 'solved') return null;
      const times = beatTimes(p);
      const endAt = (times[times.length - 1] as number) + END_GRACE;
      if (taps.some((t, i) => t > endAt || (i > 0 && t < (taps[i - 1] as number)))) return null;
      if (!evaluateTaps(p, taps).passed) return null;
      // La partie ne se termine qu'à la fin de la séquence (dernière balise + délai de grâce), après le démarrage.
      const minMs = Math.max(base, endAt);
      return { moves: taps.length, penaltyMs: 0, minMs };
    }
  }
}
