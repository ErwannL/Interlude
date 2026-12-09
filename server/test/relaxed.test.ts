/** Mode détendu (WCAG 2.2.1) : résultat jamais classé, compté pour les séries, vérifié selon les règles du mode. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LEAD_IN, beatTimes } from '../../src/games/cadence/logic.js';
import { Store } from '../src/db.js';
import { puzzleFor } from '../src/verify.js';
import { startHarness, type Harness } from './harness.js';
import { play, playChallenge, solutionOf } from './play.js';

const DAY = '2026-12-09';

let h: Harness;
let n = 0;
async function newPlayer(team = 'b-relaxed'): Promise<{ cookie: string; id: string }> {
  const id = `u-r${++n}`;
  h.orqea.addUser(`tok-${id}`, { user: { id, displayName: `Détendu ${n}` }, board: { id: team, name: `Équipe ${team}` } });
  return { cookie: await h.login(`tok-${id}`), id };
}
const board = async (cookie: string, game: string) =>
  (await h.req('GET', `/api/leaderboard?game=${game}&date=${DAY}`, { cookie })).body as { player: { id: string }; timeMs: number }[];

beforeAll(async () => {
  h = await startHarness();
});
afterAll(async () => {
  await h.close();
});

describe('mode détendu : Cadence', () => {
  it('résultat accepté mais absent du classement ; la série le compte', async () => {
    const p = await newPlayer();
    const other = await newPlayer();
    expect(await play(h, p.cookie, { gameId: 'cadence', mode: 'relaxed', elapsedMs: 120_000 })).toEqual({ status: 201, body: { accepted: true } });
    // Un joueur classé, lui, apparaît.
    expect((await play(h, other.cookie, { gameId: 'cadence', elapsedMs: 120_000 })).status).toBe(201);
    const ids = (await board(p.cookie, 'cadence')).map((e) => e.player.id);
    expect(ids).toContain(other.id);
    expect(ids).not.toContain(p.id);
    // Compte pour les séries (jour résolu).
    const streaks = await h.req('GET', '/api/streaks', { cookie: p.cookie });
    expect((streaks.body as { best: number }).best).toBeGreaterThanOrEqual(1);
  });

  it('la solution est rejugée avec les règles du mode', async () => {
    const p = await newPlayer();
    const puzzle = puzzleFor('cadence', DAY) as { intervals: number[] };
    // Calendrier normal déclaré en mode détendu : refusé (le rythme est ralenti).
    const normalTaps = beatTimes(puzzle as never);
    expect((await play(h, p.cookie, { gameId: 'cadence', mode: 'relaxed', solution: { outcome: 'solved', taps: normalTaps }, elapsedMs: 120_000 })).status).toBe(422);
    // Calendrier détendu déclaré en mode normal : refusé aussi.
    const relaxedTaps = (solutionOf('cadence', DAY, 'relaxed') as { taps: number[] }).taps;
    expect(relaxedTaps[0]).toBe(LEAD_IN * 2);
    expect((await play(h, p.cookie, { gameId: 'cadence', solution: { outcome: 'solved', taps: relaxedTaps }, elapsedMs: 120_000 })).status).toBe(422);
    // Fenêtre élargie : 250 ms d'écart passent en détendu (hors fenêtre normale de 140 ms).
    const loose = relaxedTaps.map((t) => t + 250);
    expect((await play(h, p.cookie, { gameId: 'cadence', mode: 'relaxed', solution: { outcome: 'solved', taps: loose }, elapsedMs: 120_000 })).status).toBe(201);
  });
});

describe('mode détendu : Sprint', () => {
  it('aucune pénalité en mode détendu, pénalité en mode normal, même journal', async () => {
    const log = [...(solutionOf('sprint', DAY) as { log: [number, number][] }).log];
    // Une erreur volontaire en tête du journal : première carte dans une mauvaise colonne.
    const [card, col] = log[0] as [number, number];
    const withError = [[card, (col + 1) % 3], ...log];
    const relaxed = await newPlayer('b-sprint-r');
    const ranked = await newPlayer('b-sprint-n');
    expect((await play(h, relaxed.cookie, { gameId: 'sprint', mode: 'relaxed', solution: { log: withError }, elapsedMs: 60_000 })).status).toBe(201);
    expect((await play(h, ranked.cookie, { gameId: 'sprint', solution: { log: withError }, elapsedMs: 60_000 })).status).toBe(201);
    const rankedEntry = (await board(ranked.cookie, 'sprint')).find((e) => e.player.id === ranked.id);
    expect(rankedEntry?.timeMs).toBe(65_000);
    expect((await board(relaxed.cookie, 'sprint')).find((e) => e.player.id === relaxed.id)).toBeUndefined();
    // Le résultat détendu est bien stocké, avec 60 s sans pénalité.
    expect(h.store.getResult('b-sprint-r', relaxed.id, 'sprint', DAY)).toMatchObject({ timeMs: 60_000, relaxed: true });
  });
});

describe('mode : validation du corps', () => {
  it('refuse un mode inconnu (400) et le mode détendu hors Cadence et Sprint (422)', async () => {
    const p = await newPlayer();
    expect((await play(h, p.cookie, { gameId: 'entracte', mode: 'turbo' })).status).toBe(400);
    expect((await play(h, p.cookie, { gameId: 'entracte', mode: 42 })).status).toBe(400);
    expect((await play(h, p.cookie, { gameId: 'entracte', mode: 'relaxed' })).status).toBe(422);
    expect((await board(p.cookie, 'entracte')).some((e) => e.player.id === p.id)).toBe(false);
  });

  it('mode « normal » explicite = comportement historique (classé)', async () => {
    const p = await newPlayer();
    expect((await play(h, p.cookie, { gameId: 'sprint', mode: 'normal', elapsedMs: 60_000 })).status).toBe(201);
    expect((await board(p.cookie, 'sprint')).some((e) => e.player.id === p.id)).toBe(true);
  });

  it('le premier résultat fait foi : un résultat détendu ne peut pas être remplacé par un classé', async () => {
    const p = await newPlayer();
    expect((await play(h, p.cookie, { gameId: 'sprint', mode: 'relaxed', elapsedMs: 60_000 })).status).toBe(201);
    const again = await play(h, p.cookie, { gameId: 'sprint', elapsedMs: 60_000 });
    expect(again.body).toEqual({ accepted: false });
    expect((await board(p.cookie, 'sprint')).some((e) => e.player.id === p.id)).toBe(false);
  });
});

describe('mode détendu : défis', () => {
  it('un résultat détendu ne peut pas servir de score à battre', async () => {
    const p = await newPlayer();
    expect((await play(h, p.cookie, { gameId: 'sprint', mode: 'relaxed', elapsedMs: 60_000 })).status).toBe(201);
    const r = await h.req('POST', '/api/challenges', { cookie: p.cookie, body: { gameId: 'sprint', date: DAY } });
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ error: 'relaxed_result' });
  });
});

describe('mode détendu : réponse à un défi', () => {
  it('le résultat détendu du répondant est ignoré : il doit jouer le défi en mode normal', async () => {
    const author = await newPlayer('b-chal');
    h.seedSolved({ id: author.id, displayName: 'Auteur' }, 'b-chal', 'sprint', DAY, 600_000, 20);
    const created = await h.req('POST', '/api/challenges', { cookie: author.cookie, body: { gameId: 'sprint', date: DAY } });
    expect(created.status).toBe(201);
    const ch = created.body as { id: string };
    const p = await newPlayer('b-chal');
    expect((await play(h, p.cookie, { gameId: 'sprint', mode: 'relaxed', elapsedMs: 60_000 })).status).toBe(201);
    // Sans départ de défi : le résultat détendu n'est pas repris comme réponse.
    const noStart = await h.req('POST', `/api/challenges/${ch.id}/respond`, { cookie: p.cookie, body: { solved: true } });
    expect(noStart.status).toBe(422);
    const r = await playChallenge(h, p.cookie, { id: ch.id, gameId: 'sprint', date: DAY }, { elapsedMs: 60_000 });
    expect(r.status).toBe(200);
  });
});

describe('migration et export', () => {
  it('une base antérieure sans colonne « relaxed » est migrée (résultats existants classés)', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'interlude-mig-'));
    const file = path.join(dir, 'old.db');
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE results (team_id TEXT NOT NULL, user_id TEXT NOT NULL, display_name TEXT NOT NULL, game_id TEXT NOT NULL, date TEXT NOT NULL, time_ms INTEGER NOT NULL, moves INTEGER NOT NULL, solved INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (team_id, user_id, game_id, date));
      INSERT INTO results VALUES ('t', 'u', 'U', 'sprint', '${DAY}', 1000, 12, 1, '2026-12-09T00:00:00Z');`);
    old.close();
    const store = new Store(file);
    expect(store.getResult('t', 'u', 'sprint', DAY)).toEqual({ timeMs: 1000, moves: 12, solved: true, relaxed: false });
    expect(store.leaderboard('t', 'sprint', DAY)).toHaveLength(1);
    store.close();
  });

  it('l’export des données indique le mode de chaque résultat', async () => {
    const p = await newPlayer();
    await play(h, p.cookie, { gameId: 'sprint', mode: 'relaxed', elapsedMs: 60_000 });
    const exp = await h.req('GET', '/api/me/export', { cookie: p.cookie });
    expect((exp.body as { results: { relaxed: boolean }[] }).results[0]?.relaxed).toBe(true);
  });
});
