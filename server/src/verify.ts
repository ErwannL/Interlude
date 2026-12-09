/**
 * Vérification serveur d'une solution : le puzzle du jour est régénéré depuis la même graine que dans le navigateur
 * (modules purs de src/, sans DOM), puis l'état final envoyé par le client est rejugé avec les mêmes règles.
 * Le serveur ne croit jamais le temps du client : voir `minSolveMs` (plancher de plausibilité) et app.ts (temps mesuré).
 */
import { z } from 'zod';
import { createRng, dailySeed } from '../../src/core/seed.js';
import { END_GRACE, beatTimes, evaluateTaps, generate as generateCadence } from '../../src/games/cadence/logic.js';
import { generate as generateDemo } from '../../src/games/demo-logic.js';
import { MAX_CLICKS as ESQUISSE_MAX_CLICKS, generate as generateEsquisse, isSolved as esquisseSolved, replayClicks as replayEsquisse } from '../../src/games/esquisse/logic.js';
import { MAX_CLICKS as ENTRACTE_MAX_CLICKS, generate as generateEntracte, isSolved as entracteSolved, replayClicks as replayEntracte } from '../../src/games/entracte/logic.js';
import { MAX_FLIPS, generate as generateFocus, replayFlips } from '../../src/games/focus/logic.js';
import { MAX_ACTIONS as PASSERELLES_MAX_ACTIONS, generate as generatePasserelles, isSolved as passerellesSolved, replayActions as replayPasserelles } from '../../src/games/passerelles/logic.js';
import { MAX_CLICKS as PAUSA_MAX_CLICKS, generate as generatePausa, isSolved as pausaSolved, replayClicks as replayPausa } from '../../src/games/pausa/logic.js';
import { generate as generateRelais, validateStep } from '../../src/games/relais/logic.js';
import { MAX_ACTIONS, generate as generateRespire, isSolved as respireSolved, replayActions } from '../../src/games/respire/logic.js';
import { MAX_TRIES, WORD_LENGTH, generate as generateSidequest } from '../../src/games/sidequest/logic.js';
import { isAccepted } from '../../src/games/sidequest/words.js';
import { MAX_PLACEMENTS, PENALTY_SECONDS, COLUMNS, generate as generateSprint, replayPlacements } from '../../src/games/sprint/logic.js';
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
  // 10 à 16 îlots, au moins une vingtaine de ponts à poser.
  passerelles: 8_000,
  // Au moins une trentaine de cases à noircir.
  esquisse: 12_000,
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
  passerelles: (rng) => generatePasserelles(rng),
  esquisse: (rng) => generateEsquisse(rng),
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
  // Journaux de coups : le serveur rejoue le journal depuis la grille du jour ; tout autre champ de l'état est ignoré.
  entracte: z.object({ clicks: z.array(int.min(0).max(399)).max(ENTRACTE_MAX_CLICKS) }),
  pausa: z.object({ clicks: z.array(int.min(0).max(399)).max(PAUSA_MAX_CLICKS) }),
  respire: z.object({ actions: z.array(int.min(-2).max(399)).max(MAX_ACTIONS) }),
  sidequest: z.object({ guesses: z.array(z.string().max(16)).min(1).max(MAX_TRIES) }),
  relais: z.object({ chain: z.array(z.string().max(8)).min(2).max(60) }),
  focus: z.object({ flips: z.array(int.min(0).max(63)).max(MAX_FLIPS) }),
  sprint: z.object({
    log: z.array(z.tuple([int.min(0).max(999), int.min(0).max(COLUMNS.length - 1)])).max(MAX_PLACEMENTS),
  }),
  passerelles: z.object({ actions: z.array(int.min(-1).max(999)).max(PASSERELLES_MAX_ACTIONS) }),
  cadence: z.object({ outcome: z.enum(['solved', 'failed']), taps: z.array(z.number().finite().min(0).max(120_000)).max(300) }),
  esquisse: z.object({ clicks: z.array(int.min(0).max(99)).max(ESQUISSE_MAX_CLICKS) }),
} as const satisfies Record<GameId, z.ZodType>;

const clamp = (v: number, min: number): number => Math.min(MAX_MOVES, Math.max(min, v));

/**
 * Vérifie l'état final `solution` pour le puzzle `(gameId, date)`. Renvoie null si l'état n'est pas une solution.
 * Les coups sont déduits du journal de coups pour tous les jeux sauf Demo (jeu gabarit) : `clientMoves` ne sert qu'à lui.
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
      const { clicks } = data as z.infer<typeof SCHEMAS.entracte>;
      const cells = replayEntracte(p, clicks);
      if (!cells || !entracteSolved(cells, p.size)) return null;
      return { moves: clicks.length, penaltyMs: 0, minMs: base };
    }
    case 'esquisse': {
      const p = puzzle as ReturnType<typeof generateEsquisse>;
      const { clicks } = data as z.infer<typeof SCHEMAS.esquisse>;
      const marks = replayEsquisse(p, clicks);
      if (!marks || !esquisseSolved(p, marks)) return null;
      return { moves: clicks.length, penaltyMs: 0, minMs: base };
    }
    case 'pausa': {
      const p = puzzle as ReturnType<typeof generatePausa>;
      const { clicks } = data as z.infer<typeof SCHEMAS.pausa>;
      const marks = replayPausa(p, clicks);
      if (!marks || !pausaSolved(p, marks.flatMap((m, i) => (m === 2 ? [i] : [])))) return null;
      return { moves: clicks.length, penaltyMs: 0, minMs: base };
    }
    case 'respire': {
      const p = puzzle as ReturnType<typeof generateRespire>;
      const { actions } = data as z.infer<typeof SCHEMAS.respire>;
      const replay = replayActions(p, actions);
      if (!replay || !respireSolved(p, replay.path)) return null;
      return { moves: replay.moves, penaltyMs: 0, minMs: base };
    }
    case 'passerelles': {
      const p = puzzle as ReturnType<typeof generatePasserelles>;
      const { actions } = data as z.infer<typeof SCHEMAS.passerelles>;
      const replay = replayPasserelles(p, actions);
      if (!replay || !passerellesSolved(p, replay.bridges)) return null;
      return { moves: replay.moves, penaltyMs: 0, minMs: base };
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
      const { flips } = data as z.infer<typeof SCHEMAS.focus>;
      const end = replayFlips(p, flips);
      if (!end || end.status !== 'won') return null;
      return { moves: end.moves, penaltyMs: 0, minMs: base };
    }
    case 'sprint': {
      const p = puzzle as ReturnType<typeof generateSprint>;
      const { log } = data as z.infer<typeof SCHEMAS.sprint>;
      const end = replayPlacements(p, log);
      if (!end || end.placed.length !== p.cards.length) return null;
      return {
        moves: log.length,
        penaltyMs: end.errors * PENALTY_SECONDS * 1000,
        minMs: base * end.placed.length,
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
