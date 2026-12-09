/** Aides de test : joue une partie contre le serveur (départ, temps écoulé simulé, soumission). */
import type { PlayMode } from '../../src/core/play-mode.js';
import { MIN_SOLVE_MS, puzzleFor } from '../src/verify.js';
import type { GameId } from '../src/games.js';
import type { Harness } from './harness.js';
import { solutionFor } from './solvers.js';

export interface PlayOptions {
  gameId?: GameId;
  date?: string;
  /** Temps réellement écoulé entre le départ et la soumission (horloge simulée). */
  elapsedMs?: number;
  solved?: boolean;
  /** Valeurs envoyées par le client (le serveur doit les ignorer pour le temps). */
  timeMs?: number;
  moves?: number;
  /** Remplace l'état final calculé. */
  solution?: unknown;
  /** Ne pas appeler /start. */
  skipStart?: boolean;
  /** Mode envoyé dans le corps (absent = normal, comme un ancien client). */
  mode?: unknown;
}

export const solutionOf = (gameId: GameId, date: string, mode: PlayMode = 'normal'): unknown => solutionFor(gameId, puzzleFor(gameId, date), mode);

export const minSolveMs = MIN_SOLVE_MS;

/** Démarre (à midi UTC du jour du puzzle), laisse passer `elapsedMs`, puis soumet. L'horloge est ensuite restaurée. */
export async function play(h: Harness, cookie: string, o: PlayOptions = {}): Promise<{ status: number; body: unknown }> {
  const gameId = o.gameId ?? 'entracte';
  const date = o.date ?? '2026-12-09';
  const saved = h.clock.t;
  const noon = Date.parse(`${date}T12:00:00Z`);
  try {
    h.clock.t = noon;
    if (!o.skipStart) {
      const s = await h.req('POST', `/api/puzzles/${gameId}/start`, { cookie });
      if (s.status !== 200) throw new Error(`start failed: ${s.status} ${s.text}`);
    }
    h.clock.t = noon + (o.elapsedMs ?? 60_000);
    const solved = o.solved ?? true;
    const body: Record<string, unknown> = {
      gameId,
      date,
      timeMs: o.timeMs ?? 1,
      moves: o.moves ?? 500,
      solved,
    };
    if (o.mode !== undefined) body['mode'] = o.mode;
    if (solved) body['solution'] = o.solution ?? solutionOf(gameId, date, o.mode === 'relaxed' ? 'relaxed' : 'normal');
    const r = await h.req('POST', '/api/results', { cookie, body });
    return { status: r.status, body: r.body };
  } finally {
    h.clock.t = saved;
  }
}

export interface PlayChallengeOptions {
  /** Temps réellement écoulé entre le départ du défi et la réponse (horloge simulée). */
  elapsedMs?: number;
  solved?: boolean;
  /** Valeurs envoyées par le client (le serveur doit les ignorer). */
  timeMs?: number;
  moves?: number;
  /** Remplace l'état final calculé. */
  solution?: unknown;
  /** Ne pas appeler /start. */
  skipStart?: boolean;
}

/** Démarre un défi, laisse passer `elapsedMs`, puis répond. L'horloge est ensuite restaurée. */
export async function playChallenge(
  h: Harness,
  cookie: string,
  c: { id: string; gameId: string; date: string },
  o: PlayChallengeOptions = {},
): Promise<{ status: number; body: unknown }> {
  const saved = h.clock.t;
  const noon = Date.parse(`${c.date}T12:00:00Z`);
  try {
    h.clock.t = noon;
    if (!o.skipStart) {
      const s = await h.req('POST', `/api/challenges/${c.id}/start`, { cookie });
      if (s.status !== 200) throw new Error(`challenge start failed: ${s.status} ${s.text}`);
    }
    h.clock.t = noon + (o.elapsedMs ?? 60_000);
    const solved = o.solved ?? true;
    const body: Record<string, unknown> = { timeMs: o.timeMs ?? 1, moves: o.moves ?? 500, solved };
    if (solved) body['solution'] = o.solution ?? solutionOf(c.gameId as GameId, c.date);
    const r = await h.req('POST', `/api/challenges/${c.id}/respond`, { cookie, body });
    return { status: r.status, body: r.body };
  } finally {
    h.clock.t = saved;
  }
}
