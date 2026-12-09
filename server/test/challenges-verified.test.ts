import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GAME_IDS, type GameId } from '../src/games.js';
import { startHarness, type Harness } from './harness.js';
import { minSolveMs, play, playChallenge, solutionOf } from './play.js';

const DAY = '2026-12-09';
const PAST = '2026-12-02';

let h: Harness;
let n = 0;
interface P {
  cookie: string;
  user: { id: string; displayName: string };
}
async function newPlayer(): Promise<P> {
  const id = `u-c${++n}`;
  h.orqea.addUser(`tok-${id}`, { user: { id, displayName: `Joueur ${n}` }, board: { id: 'b1', name: 'Équipe 1' } });
  return { cookie: await h.login(`tok-${id}`), user: { id, displayName: `Joueur ${n}` } };
}
interface Ch {
  id: string;
  gameId: string;
  date: string;
  status: string;
  target: { timeMs: number; moves: number };
  response?: { timeMs: number; moves: number; solved: boolean };
}
/** Un défi sur `gameId`/`date`, dont l'auteur a un résultat résolu de 60 s et 20 coups. */
async function newChallenge(gameId: GameId, date = DAY, author?: P): Promise<{ ch: Ch; author: P }> {
  const a = author ?? (await newPlayer());
  h.seedSolved(a.user, 'b1', gameId, date, 60_000, 20);
  const r = await h.req('POST', '/api/challenges', { cookie: a.cookie, body: { gameId, date } });
  expect(r.status).toBe(201);
  return { ch: r.body as Ch, author: a };
}

beforeAll(async () => {
  h = await startHarness();
});
afterAll(async () => {
  await h.close();
});

describe('création de défi : cible = résultat vérifié de l\'auteur', () => {
  it('ignore la cible déclarée par le client', async () => {
    const a = await newPlayer();
    h.seedSolved(a.user, 'b1', 'pausa', DAY, 77_000, 33);
    const r = await h.req('POST', '/api/challenges', { cookie: a.cookie, body: { gameId: 'pausa', date: DAY, target: { timeMs: 1, moves: 1 } } });
    expect(r.status).toBe(201);
    expect((r.body as Ch).target).toEqual({ timeMs: 77_000, moves: 33 });
  });

  it('refuse sans résultat résolu (422 no_result), y compris après une partie ratée', async () => {
    const a = await newPlayer();
    const body = { gameId: 'pausa', date: DAY, target: { timeMs: 1, moves: 1 } };
    expect(await h.req('POST', '/api/challenges', { cookie: a.cookie, body })).toMatchObject({ status: 422, body: { error: 'no_result' } });
    await play(h, a.cookie, { gameId: 'sidequest', solved: false, elapsedMs: 3_000 });
    expect((await h.req('POST', '/api/challenges', { cookie: a.cookie, body: { gameId: 'sidequest', date: DAY } })).status).toBe(422);
  });

  it('un résultat réel (start + solution) permet de créer le défi', async () => {
    const a = await newPlayer();
    expect((await play(h, a.cookie, { gameId: 'focus', elapsedMs: 90_000, timeMs: 1 })).status).toBe(201);
    const r = await h.req('POST', '/api/challenges', { cookie: a.cookie, body: { gameId: 'focus', date: DAY } });
    expect(r.status).toBe(201);
    expect((r.body as Ch).target.timeMs).toBe(90_000);
  });
});

describe('POST /api/challenges/:id/start', () => {
  it('enregistre le départ une fois (le premier gagne) et exige session, X-Interlude, équipe', async () => {
    const { ch } = await newChallenge('pausa');
    const p = await newPlayer();
    const first = await h.req('POST', `/api/challenges/${ch.id}/start`, { cookie: p.cookie });
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ startedAt: new Date(h.clock.t).toISOString(), date: DAY });
    h.clock.t += 5_000;
    const second = await h.req('POST', `/api/challenges/${ch.id}/start`, { cookie: p.cookie });
    h.clock.t -= 5_000;
    expect(second.body).toEqual(first.body);
    expect((await h.req('POST', `/api/challenges/${ch.id}/start`)).status).toBe(401);
    expect((await h.req('POST', `/api/challenges/${ch.id}/start`, { cookie: p.cookie, csrf: false })).status).toBe(403);
    expect((await h.req('GET', `/api/challenges/${ch.id}/start`, { cookie: p.cookie })).status).toBe(405);
    expect((await h.req('POST', '/api/challenges/pas-un-uuid/start', { cookie: p.cookie })).status).toBe(400);
  });
});

describe('réponse de défi vérifiée : solution acceptée pour chaque jeu', () => {
  it.each([...GAME_IDS])('%s : puzzle du défi résolu, temps mesuré par le serveur', async (gameId) => {
    const { ch } = await newChallenge(gameId);
    const p = await newPlayer();
    const elapsedMs = Math.max(60_000, minSolveMs[gameId] * 30);
    const r = await playChallenge(h, p.cookie, ch, { elapsedMs });
    expect(r.status).toBe(200);
    const out = r.body as Ch;
    expect(out.response).toMatchObject({ solved: true });
    // Sprint : erreurs = 0 dans la solution de référence, donc aucune pénalité.
    expect(out.response?.timeMs).toBe(elapsedMs);
    expect(['won', 'lost', 'draw']).toContain(out.status);
  });

  it('un défi sur un jour passé rejoue la grille de ce jour-là', async () => {
    const { ch } = await newChallenge('entracte', PAST);
    const p = await newPlayer();
    expect((await playChallenge(h, p.cookie, ch, { elapsedMs: 50_000, solution: solutionOf('entracte', DAY) })).status).toBe(422);
    expect((await playChallenge(h, p.cookie, ch, { elapsedMs: 50_000 })).status).toBe(200);
  });
});

describe('réponse de défi vérifiée : falsification', () => {
  it('ignore timeMs et moves forgés (temps serveur, coups du journal)', async () => {
    const { ch } = await newChallenge('pausa');
    const liar = await newPlayer();
    const r = await playChallenge(h, liar.cookie, ch, { elapsedMs: 50_000, timeMs: 1, moves: 1 });
    expect(r.status).toBe(200);
    const clicks = (solutionOf('pausa', DAY) as { clicks: number[] }).clicks.length;
    expect((r.body as Ch).response).toEqual({ timeMs: 50_000, moves: clicks, solved: true });
    // Cible 60 s : un temps forgé à 1 ms aurait gagné, le temps réel de 50 s gagne aussi, mais avec 50 s.
    const slow = await newChallenge('pausa');
    const r2 = await playChallenge(h, (await newPlayer()).cookie, slow.ch, { elapsedMs: 120_000, timeMs: 1, moves: 1 });
    expect((r2.body as Ch).status).toBe('lost');
  });

  it('refuse sans départ de défi (422 no_start), résolu ou non, même avec un départ de puzzle', async () => {
    const { ch } = await newChallenge('pausa');
    const p = await newPlayer();
    // Un départ de puzzle ordinaire ne remplace pas le départ du défi.
    await h.req('POST', '/api/puzzles/pausa/start', { cookie: p.cookie });
    expect(await playChallenge(h, p.cookie, ch, { skipStart: true })).toEqual({ status: 422, body: { error: 'no_start' } });
    expect((await playChallenge(h, p.cookie, ch, { skipStart: true, solved: false })).status).toBe(422);
    expect(h.store.getChallenge('b1', ch.id)?.status).toBe('pending');
  });

  it('refuse une solution invalide (422 invalid_solution) ou absente, défi toujours en attente', async () => {
    const { ch } = await newChallenge('entracte');
    const p = await newPlayer();
    const good = solutionOf('entracte', DAY) as { clicks: number[] };
    expect(await playChallenge(h, p.cookie, ch, { solution: { clicks: good.clicks.slice(1) } })).toEqual({ status: 422, body: { error: 'invalid_solution' } });
    expect((await playChallenge(h, p.cookie, ch, { solution: { path: [1] } })).status).toBe(422);
    expect((await playChallenge(h, p.cookie, ch, { solution: 'oui' })).status).toBe(422);
    expect(h.store.getChallenge('b1', ch.id)?.status).toBe('pending');
    // Le départ de la première tentative fait foi : le temps compte depuis lui, un essai raté n'efface rien.
    expect((await playChallenge(h, p.cookie, ch, { elapsedMs: 40_000 })).status).toBe(200);
  });

  it('refuse un défi trop rapide (422 too_fast) et accepte exactement le plancher', async () => {
    const { ch } = await newChallenge('entracte');
    const p = await newPlayer();
    expect(await playChallenge(h, p.cookie, ch, { elapsedMs: minSolveMs.entracte - 1 })).toEqual({ status: 422, body: { error: 'too_fast' } });
    // Le départ est inchangé (premier départ) : avancer l'horloge suffit à passer le plancher.
    expect((await playChallenge(h, p.cookie, ch, { elapsedMs: minSolveMs.entracte })).status).toBe(200);
  });

  it('Sprint : +5 s par erreur ajoutés par le serveur, coups = journal', async () => {
    const { ch } = await newChallenge('sprint');
    const p = await newPlayer();
    const { log } = solutionOf('sprint', DAY) as { log: [number, number][] };
    const wrong = log.slice(0, 2).map(([id, col]) => [id, (col + 1) % 3]);
    const r = await playChallenge(h, p.cookie, ch, { elapsedMs: 40_000, solution: { log: [...wrong, ...log] }, timeMs: 1, moves: 1 });
    expect((r.body as Ch).response).toEqual({ timeMs: 50_000, moves: log.length + 2, solved: true });
  });

  it('une partie ratée avec départ est une défaite', async () => {
    const { ch } = await newChallenge('sidequest');
    const p = await newPlayer();
    const r = await playChallenge(h, p.cookie, ch, { solved: false, elapsedMs: 3_000 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: 'lost', response: { solved: false, timeMs: 3_000 } });
  });

  it('le corps d\'un autre joueur ne donne rien sans son propre départ ; chacun est jugé avec son propre départ', async () => {
    const { ch } = await newChallenge('focus');
    const a = await newPlayer();
    const mallory = await newPlayer();
    await h.req('POST', `/api/challenges/${ch.id}/start`, { cookie: a.cookie });
    const body = { timeMs: 1, moves: 1, solved: true, solution: solutionOf('focus', DAY) };
    expect((await h.req('POST', `/api/challenges/${ch.id}/respond`, { cookie: mallory.cookie, body })).status).toBe(422);
  });

  it('valide le corps (zod strict) : champs inconnus, types, solution énorme', async () => {
    const { ch } = await newChallenge('pausa');
    const p = await newPlayer();
    await h.req('POST', `/api/challenges/${ch.id}/start`, { cookie: p.cookie });
    for (const body of [{ solved: 'oui' }, { solved: true, extra: 1 }, { solved: true, timeMs: -1 }, {}, { solved: true, moves: 1.5 }]) {
      expect((await h.req('POST', `/api/challenges/${ch.id}/respond`, { cookie: p.cookie, body })).status, JSON.stringify(body)).toBe(400);
    }
    expect((await h.req('POST', `/api/challenges/${ch.id}/respond`, { cookie: p.cookie, raw: JSON.stringify({ solved: true, solution: 'x'.repeat(20_000) }) })).status).toBe(413);
  });
});

describe('réponse de défi : puzzle déjà joué', () => {
  it('utilise le résultat vérifié du joueur et ignore le corps', async () => {
    const { ch } = await newChallenge('focus');
    const p = await newPlayer();
    expect((await play(h, p.cookie, { gameId: 'focus', elapsedMs: 45_000 })).status).toBe(201);
    const own = h.store.getResult('b1', p.user.id, 'focus', DAY)!;
    const r = await h.req('POST', `/api/challenges/${ch.id}/respond`, { cookie: p.cookie, body: { timeMs: 1, moves: 1, solved: true } });
    expect(r.status).toBe(200);
    expect((r.body as Ch).response).toEqual({ timeMs: own.timeMs, moves: own.moves, solved: own.solved });
    expect((r.body as Ch).status).toBe('won');
  });

  it('une partie ratée du jour donne une défaite même si le client déclare une victoire', async () => {
    const { ch } = await newChallenge('sidequest');
    const p = await newPlayer();
    await play(h, p.cookie, { gameId: 'sidequest', solved: false, elapsedMs: 3_000 });
    const r = await h.req('POST', `/api/challenges/${ch.id}/respond`, { cookie: p.cookie, body: { timeMs: 1, moves: 1, solved: true, solution: solutionOf('sidequest', DAY) } });
    expect(r.body).toMatchObject({ status: 'lost', response: { solved: false } });
  });
});

describe('défis : RGPD et nettoyage', () => {
  it('l\'export contient le départ de défi, la suppression l\'efface', async () => {
    const { ch } = await newChallenge('pausa');
    const p = await newPlayer();
    await h.req('POST', `/api/challenges/${ch.id}/start`, { cookie: p.cookie });
    const exp = (await h.req('GET', '/api/me/export', { cookie: p.cookie })).body as { challengeStarts: unknown[] };
    expect(exp.challengeStarts).toEqual([{ challengeId: ch.id, startedAt: new Date(h.clock.t).toISOString() }]);
    expect((await h.req('DELETE', '/api/me', { cookie: p.cookie })).status).toBe(204);
    expect(h.store.exportUser(p.user.id).challengeStarts).toEqual([]);
  });

  it('les départs d\'un défi supprimé avec son auteur disparaissent', async () => {
    const { ch, author } = await newChallenge('pausa');
    const p = await newPlayer();
    await h.req('POST', `/api/challenges/${ch.id}/start`, { cookie: p.cookie });
    expect(h.store.getChallengeStart(ch.id, p.user.id)).not.toBeNull();
    await h.req('DELETE', '/api/me', { cookie: author.cookie });
    expect(h.store.getChallengeStart(ch.id, p.user.id)).toBeNull();
  });
});
