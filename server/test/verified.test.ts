import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GAME_IDS, type GameId } from '../src/games.js';
import { puzzleFor } from '../src/verify.js';
import { startHarness, type Harness } from './harness.js';
import { minSolveMs, play, solutionOf } from './play.js';

const DAY = '2026-12-09';

let h: Harness;
let n = 0;
/** Un joueur neuf par test : aucun départ ni résultat résiduel. */
async function newPlayer(team = 'b1'): Promise<{ cookie: string; id: string }> {
  const id = `u-p${++n}`;
  h.orqea.addUser(`tok-${id}`, { user: { id, displayName: `Joueur ${n}` }, board: { id: team, name: `Équipe ${team}` } });
  return { cookie: await h.login(`tok-${id}`), id };
}
const board = async (cookie: string, game: string, date = DAY) =>
  (await h.req('GET', `/api/leaderboard?game=${game}&date=${date}`, { cookie })).body as {
    player: { id: string };
    timeMs: number;
    moves: number;
    solved: boolean;
  }[];
const entryOf = async (p: { cookie: string; id: string }, game: string) =>
  (await board(p.cookie, game)).find((e) => e.player.id === p.id);

beforeAll(async () => {
  h = await startHarness();
});
afterAll(async () => {
  await h.close();
});

describe('POST /api/puzzles/:gameId/start', () => {
  it('enregistre le départ une fois (le premier gagne) et renvoie {startedAt, date}', async () => {
    const p = await newPlayer();
    const first = await h.req('POST', '/api/puzzles/pausa/start', { cookie: p.cookie });
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ startedAt: new Date(h.clock.t).toISOString(), date: DAY });
    h.clock.t += 5_000;
    const second = await h.req('POST', '/api/puzzles/pausa/start', { cookie: p.cookie });
    h.clock.t -= 5_000;
    expect(second.body).toEqual(first.body);
  });

  it('exige une session, X-Interlude et un jeu connu', async () => {
    const p = await newPlayer();
    expect((await h.req('POST', '/api/puzzles/pausa/start')).status).toBe(401);
    expect((await h.req('POST', '/api/puzzles/pausa/start', { cookie: p.cookie, csrf: false })).status).toBe(403);
    expect((await h.req('POST', '/api/puzzles/inconnu/start', { cookie: p.cookie })).status).toBe(404);
    expect((await h.req('GET', '/api/puzzles/pausa/start', { cookie: p.cookie })).status).toBe(405);
  });
});

describe('classement vérifié : solution acceptée pour chaque jeu', () => {
  it.each([...GAME_IDS])('%s : puzzle généré avec la graine, résolu, accepté', async (gameId) => {
    const p = await newPlayer();
    const elapsedMs = Math.max(60_000, minSolveMs[gameId] * 30);
    const r = await play(h, p.cookie, { gameId, elapsedMs });
    expect(r).toEqual({ status: 201, body: { accepted: true } });
    const entry = await entryOf(p, gameId);
    expect(entry).toMatchObject({ solved: true });
    expect(entry?.timeMs).toBe(elapsedMs);
  });
});

describe('classement vérifié : solutions refusées (422 invalid_solution)', () => {
  const corrupt: Record<GameId, (good: unknown) => unknown> = {
    entracte: (g) => ({ clicks: (g as { clicks: number[] }).clicks.slice(1) }),
    pausa: (g) => ({ clicks: (g as { clicks: number[] }).clicks.slice(2) }),
    respire: (g) => ({ actions: [...(g as { actions: number[] }).actions].reverse() }),
    // Le mot du jour change : on envoie un mot accepté qui n'est pas la cible.
    sidequest: () => ({
      guesses: [(puzzleFor('sidequest', DAY) as { target: string }).target === 'ABORD' ? 'ACIDE' : 'ABORD'],
    }),
    relais: (g) => ({ chain: (g as { chain: string[] }).chain.slice(0, -1) }),
    focus: (g) => {
      const f = [...(g as { flips: number[] }).flips];
      [f[1], f[2]] = [f[2] as number, f[1] as number];
      return { flips: f };
    },
    sprint: (g) => ({ log: (g as { log: unknown[] }).log.slice(1) }),
    cadence: () => ({ outcome: 'solved', taps: [] }),
    passerelles: (g) => ({ actions: (g as { actions: number[] }).actions.slice(1) }),
    esquisse: (g) => ({ clicks: (g as { clicks: number[] }).clicks.slice(1) }),
  };

  it.each([...GAME_IDS])('%s : état final incorrect', async (gameId) => {
    const p = await newPlayer();
    const r = await play(h, p.cookie, { gameId, solution: corrupt[gameId](solutionOf(gameId, DAY)) });
    expect(r).toEqual({ status: 422, body: { error: 'invalid_solution' } });
    expect(await entryOf(p, gameId)).toBeUndefined();
  });

  it('refuse une victoire sans état final, un état mal formé et un état d\'un autre jeu', async () => {
    const p = await newPlayer();
    await h.req('POST', '/api/puzzles/pausa/start', { cookie: p.cookie });
    h.clock.t += 60_000;
    try {
      for (const solution of [undefined, null, 'oui', 42, [], {}, { path: [1, 2, 3] }]) {
        const body: Record<string, unknown> = { gameId: 'pausa', date: DAY, timeMs: 1, moves: 1, solved: true };
        if (solution !== undefined) body['solution'] = solution;
        const r = await h.req('POST', '/api/results', { cookie: p.cookie, body });
        expect(r.status, JSON.stringify(solution)).toBe(422);
      }
    } finally {
      h.clock.t -= 60_000;
    }
  });

  it('Sidequest et Relais : essais en trop, mot inconnu, arrivée atteinte trop tôt', async () => {
    const p = await newPlayer();
    const target = (puzzleFor('sidequest', DAY) as { target: string }).target;
    const filler = ['ABORD', 'ACIDE', 'ACTIF', 'ADIEU', 'AIGLE', 'AIMER', 'ALBUM', 'ALLER', 'AMANT', 'AMOUR'].filter((w) => w !== target);
    const sq = (guesses: string[]) => play(h, p.cookie, { gameId: 'sidequest', solution: { guesses } });
    expect((await sq([...filler.slice(0, 8), target])).status).toBe(422);
    expect((await sq(['ZZZZZ', target])).status).toBe(422);
    expect((await sq([target, target])).status).toBe(422);
    const { chain } = solutionOf('relais', DAY) as { chain: string[] };
    const rl = (c: (string | undefined)[]) => play(h, p.cookie, { gameId: 'relais', solution: { chain: c } });
    expect((await rl([chain[0], ...chain.slice(2)])).status).toBe(422);
    expect((await rl([...chain, chain[0]])).status).toBe(422);
  });

  it('Sprint : carte en double, inconnue, colonne hors plage ou rangement après la fin', async () => {
    const p = await newPlayer();
    const { log } = solutionOf('sprint', DAY) as { log: [number, number][] };
    const sp = (l: unknown[]) => play(h, p.cookie, { gameId: 'sprint', solution: { log: l } });
    expect((await sp([...log.slice(1), log[1]])).status).toBe(422);
    expect((await sp([...log.slice(1), [999, 0]])).status).toBe(422);
    expect((await sp([...log.slice(1), [log[0]?.[0], 7]])).status).toBe(422);
    expect((await sp([...log, log[0]])).status).toBe(422);
  });

  it('Cadence : taps hors cible, désordonnés ou après la fin, résultat « raté » déguisé', async () => {
    const p = await newPlayer();
    const { taps } = solutionOf('cadence', DAY) as { taps: number[] };
    const cd = (outcome: string, t: number[]) => play(h, p.cookie, { gameId: 'cadence', solution: { outcome, taps: t } });
    expect((await cd('solved', taps.map((t) => t + 200))).status).toBe(422); // hors fenêtre de réussite
    expect((await cd('solved', [...taps].reverse())).status).toBe(422);
    expect((await cd('solved', [...taps, 10 ** 6])).status).toBe(422);
    expect((await cd('failed', taps)).status).toBe(422);
    // Marteler en plus des bonnes balises : trop de taps parasites.
    expect((await cd('solved', [...taps, ...taps.map((t) => t + 150)].sort((a, b) => a - b))).status).toBe(422);
  });
});

describe('classement vérifié : temps mesuré par le serveur', () => {
  it('ignore le timeMs falsifié du client', async () => {
    const liar = await newPlayer();
    const honest = await newPlayer();
    await play(h, liar.cookie, { gameId: 'focus', elapsedMs: 120_000, timeMs: 1 });
    await play(h, honest.cookie, { gameId: 'focus', elapsedMs: 90_000, timeMs: 24 * 3_600_000 });
    const lb = (await board(liar.cookie, 'focus')).filter((e) => [liar.id, honest.id].includes(e.player.id));
    expect(lb.map((e) => [e.player.id, e.timeMs])).toEqual([
      [honest.id, 90_000],
      [liar.id, 120_000],
    ]);
  });

  it('Sprint : +5 s par erreur, ajoutés par le serveur', async () => {
    const p = await newPlayer();
    const { log } = solutionOf('sprint', DAY) as { log: [number, number][] };
    // Trois mauvais rangements (mauvaise colonne) intercalés : les erreurs sont recalculées par le serveur.
    const wrong = log.slice(0, 3).map(([id, col]) => [id, (col + 1) % 3]);
    const r = await play(h, p.cookie, { gameId: 'sprint', elapsedMs: 40_000, solution: { log: [...wrong, ...log] } });
    expect(r.status).toBe(201);
    expect(await entryOf(p, 'sprint')).toMatchObject({ timeMs: 55_000, moves: log.length + 3 });
  });

  it('Sidequest : les coups viennent de l\'état, pas du client', async () => {
    const p = await newPlayer();
    await play(h, p.cookie, { gameId: 'sidequest', elapsedMs: 30_000, moves: 99_999 });
    expect((await entryOf(p, 'sidequest'))?.moves).toBe(1);
  });

  it('Pausa, Entracte, Respire, Focus : les coups viennent du journal, pas du client', async () => {
    for (const gameId of ['pausa', 'entracte', 'respire', 'focus'] as const) {
      const p = await newPlayer();
      await play(h, p.cookie, { gameId, moves: 1 });
      const sol = solutionOf(gameId, DAY) as Record<string, number[]>;
      const log = sol['clicks'] ?? sol['actions'] ?? sol['flips'];
      // Focus : un coup = deux retournements.
      expect((await entryOf(p, gameId))?.moves, gameId).toBe(gameId === 'focus' ? (log?.length ?? 0) / 2 : log?.length);
    }
  });
});

describe('classement vérifié : rejeu, départ manquant, trop rapide', () => {
  it('refuse le départ manquant (422 no_start), résolu ou non', async () => {
    const p = await newPlayer();
    expect(await play(h, p.cookie, { gameId: 'entracte', skipStart: true })).toEqual({ status: 422, body: { error: 'no_start' } });
    expect((await play(h, p.cookie, { gameId: 'entracte', skipStart: true, solved: false })).status).toBe(422);
    // Un départ sur un autre jeu ne compte pas.
    await h.req('POST', '/api/puzzles/pausa/start', { cookie: p.cookie });
    expect((await play(h, p.cookie, { gameId: 'entracte', skipStart: true })).status).toBe(422);
    expect(await entryOf(p, 'entracte')).toBeUndefined();
  });

  it('refuse un résultat trop rapide (422 too_fast) et accepte exactement le plancher', async () => {
    const steps = (solutionOf('relais', DAY) as { chain: string[] }).chain.length - 1;
    const floors: Partial<Record<GameId, number>> = {
      entracte: minSolveMs.entracte,
      pausa: minSolveMs.pausa,
      respire: minSolveMs.respire,
      passerelles: minSolveMs.passerelles,
      sidequest: minSolveMs.sidequest,
      relais: minSolveMs.relais * steps,
      focus: minSolveMs.focus,
      sprint: minSolveMs.sprint * 12,
      esquisse: minSolveMs.esquisse,
    };
    for (const [gameId, min] of Object.entries(floors) as [GameId, number][]) {
      const p = await newPlayer();
      if (min > 0) {
        expect(await play(h, p.cookie, { gameId, elapsedMs: min - 1 }), gameId).toEqual({ status: 422, body: { error: 'too_fast' } });
      }
      expect((await play(h, p.cookie, { gameId, elapsedMs: min })).status, gameId).toBe(201);
    }
  });

  it('Cadence : le plancher suit la durée de la séquence', async () => {
    const p = await newPlayer();
    expect(await play(h, p.cookie, { gameId: 'cadence', elapsedMs: 9_000 })).toEqual({ status: 422, body: { error: 'too_fast' } });
    expect((await play(h, p.cookie, { gameId: 'cadence', elapsedMs: 60_000 })).status).toBe(201);
  });

  it('un résultat « raté » est accepté sans état final, mais exige un départ', async () => {
    const p = await newPlayer();
    expect((await play(h, p.cookie, { gameId: 'sidequest', solved: false, elapsedMs: 3_000 })).status).toBe(201);
    expect(await entryOf(p, 'sidequest')).toMatchObject({ solved: false });
  });

  it('rejeu : la seconde soumission est ignorée (200 accepted:false), classement inchangé', async () => {
    const p = await newPlayer();
    expect((await play(h, p.cookie, { gameId: 'respire', elapsedMs: 70_000 })).status).toBe(201);
    const before = await board(p.cookie, 'respire');
    expect(await play(h, p.cookie, { gameId: 'respire', elapsedMs: 20_000 })).toEqual({ status: 200, body: { accepted: false } });
    expect(await play(h, p.cookie, { gameId: 'respire', elapsedMs: 20_000, solution: { path: [] } })).toEqual({
      status: 200,
      body: { accepted: false },
    });
    expect(await board(p.cookie, 'respire')).toEqual(before);
  });

  it('rejouer la requête d\'un autre joueur ne change rien pour lui', async () => {
    const alice = await newPlayer();
    const mallory = await newPlayer();
    expect((await play(h, alice.cookie, { gameId: 'focus', elapsedMs: 80_000 })).status).toBe(201);
    const aliceEntry = await entryOf(alice, 'focus');
    // Corps copié d'Alice, sans départ pour Mallory : refusé.
    const body = { gameId: 'focus', date: DAY, timeMs: 1, moves: 8, solved: true, solution: solutionOf('focus', DAY) };
    expect((await h.req('POST', '/api/results', { cookie: mallory.cookie, body })).status).toBe(422);
    // Avec son propre départ, son résultat est classé avec SON temps, jamais celui d'Alice.
    expect((await play(h, mallory.cookie, { gameId: 'focus', elapsedMs: 100_000 })).status).toBe(201);
    expect(await entryOf(alice, 'focus')).toEqual(aliceEntry);
    expect((await entryOf(mallory, 'focus'))?.timeMs).toBe(100_000);
  });
});

describe('classement vérifié : RGPD', () => {
  it('l\'export contient les sessions (champs non secrets), jamais le jeton scellé ni l\'empreinte du cookie', async () => {
    const p = await newPlayer();
    const res = await h.req('GET', '/api/me/export', { cookie: p.cookie });
    const exp = res.body as { sessions: Record<string, unknown>[] };
    expect(exp.sessions).toHaveLength(1);
    expect(Object.keys(exp.sessions[0] as object).sort()).toEqual(['createdAt', 'displayName', 'expiresAt', 'lastValidatedAt', 'teamId', 'teamName']);
    expect(exp.sessions[0]).toMatchObject({ teamId: 'b1' });
    const sid = p.cookie.split('=')[1] as string;
    expect(res.text).not.toContain(sid);
    expect(res.text.toLowerCase()).not.toContain('sealed');
    const row = h.store.exportUser(p.id).sessions[0] as Record<string, unknown>;
    expect(row['createdAt']).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('l\'export contient les départs, la suppression les efface', async () => {
    const p = await newPlayer();
    await play(h, p.cookie, { gameId: 'entracte' });
    const exp = (await h.req('GET', '/api/me/export', { cookie: p.cookie })).body as { starts: unknown[] };
    expect(exp.starts).toEqual([{ teamId: 'b1', gameId: 'entracte', date: DAY, startedAt: `${DAY}T12:00:00.000Z` }]);
    expect((await h.req('DELETE', '/api/me', { cookie: p.cookie })).status).toBe(204);
    expect(h.store.exportUser(p.id).starts).toEqual([]);
  });
});
