/**
 * Classement PERSONNEL : quand Orqea donne un `circle`, chaque joueur ne voit que lui-même et les personnes de son cercle
 * (collaborateurs Orqea ayant accès à Interlude), sur toutes les lectures sociales. Sans `circle`, toute l'équipe (ancien
 * comportement). Le cercle est rafraîchi à chaque revalidation : perdre l'accès à un board retire la personne.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { encodeCursor } from '../src/app.js';
import { Store } from '../src/db.js';
import { circleIds } from '../src/orqea.js';
import { startHarness, type Harness } from './harness.js';

const SPACE = { id: 'orqea', name: 'Orqea' };
const DAY = '2026-12-09';
const P = (id: string, displayName = id): { id: string; displayName: string } => ({ id, displayName });
const ANA = P('u-ana', 'Ana');
const BEN = P('u-ben', 'Ben');
const CLE = P('u-cle', 'Clé');
const DAN = P('u-dan', 'Dan');

let h: Harness;
beforeEach(async () => {
  h = await startHarness();
});
afterEach(async () => {
  await h.close();
});

function account(token: string, user: { id: string; displayName: string }, circle: { id: string; displayName: string }[]): void {
  h.orqea.addUser(token, { user, board: SPACE, circle });
}

const ids = (rows: unknown): string[] => (rows as { player: { id: string } }[]).map((r) => r.player.id).sort();

async function board(cookie: string): Promise<string[]> {
  return ids((await h.req('GET', `/api/leaderboard?game=pausa&date=${DAY}`, { cookie })).body);
}

describe('cercle personnel', () => {
  beforeEach(() => {
    for (const p of [ANA, BEN, CLE, DAN]) h.seedSolved(p, SPACE.id, 'pausa', DAY);
  });

  it('seul sur tous ses boards : le classement ne montre que lui', async () => {
    account('tok-ana', ANA, [ANA]);
    expect(await board(await h.login('tok-ana'))).toEqual(['u-ana']);
  });

  it('un board partagé : lui et ses collaborateurs, pas les autres', async () => {
    account('tok-ana', ANA, [ANA, BEN, CLE]);
    expect(await board(await h.login('tok-ana'))).toEqual(['u-ana', 'u-ben', 'u-cle']);
  });

  it('plusieurs boards, doublons : chaque personne une fois, et soi même si Orqea l’omet', async () => {
    account('tok-ana', ANA, [BEN, CLE, BEN, DAN, CLE]);
    expect(await board(await h.login('tok-ana'))).toEqual(['u-ana', 'u-ben', 'u-cle', 'u-dan']);
  });

  it('chaque joueur a SA liste : Ben voit Ana, Ana ne voit pas Dan', async () => {
    account('tok-ana', ANA, [ANA, BEN]);
    account('tok-ben', BEN, [BEN, ANA, DAN]);
    expect(await board(await h.login('tok-ana'))).toEqual(['u-ana', 'u-ben']);
    expect(await board(await h.login('tok-ben'))).toEqual(['u-ana', 'u-ben', 'u-dan']);
  });

  it('perdre l’accès au board commun retire la personne à la revalidation suivante', async () => {
    account('tok-ana', ANA, [ANA, BEN]);
    const cookie = await h.login('tok-ana');
    expect(await board(cookie)).toEqual(['u-ana', 'u-ben']);
    account('tok-ana', ANA, [ANA]);
    h.clock.t += 301_000;
    expect(await board(cookie)).toEqual(['u-ana']);
  });

  it('saison et badges d’équipe suivent le cercle', async () => {
    account('tok-ana', ANA, [ANA, BEN]);
    const cookie = await h.login('tok-ana');
    const season = (await h.req('GET', `/api/season?month=2026-12`, { cookie })).body as { standings: unknown };
    expect(ids(season.standings)).toEqual(['u-ana', 'u-ben']);
    const badges = (await h.req('GET', '/api/badges?scope=team', { cookie })).body as { team: unknown };
    expect(ids(badges.team).every((id) => id === 'u-ben')).toBe(true);
  });

  it('fil et défis : ceux du cercle seulement ; un défi d’un inconnu n’existe pas (404)', async () => {
    account('tok-ana', ANA, [ANA, BEN]);
    account('tok-ben', BEN, [BEN, ANA]);
    account('tok-dan', DAN, [DAN, BEN]);
    const ana = await h.login('tok-ana');
    const ben = await h.login('tok-ben');
    const dan = await h.login('tok-dan');
    await h.req('POST', '/api/feed', { cookie: ben, body: { text: 'Bonjour' } });
    await h.req('POST', '/api/feed', { cookie: dan, body: { text: 'Salut' } });
    expect(ids((await h.req('GET', '/api/feed', { cookie: ana })).body)).toEqual(['u-ben']);

    const fromDan = (await h.req('POST', '/api/challenges', { cookie: dan, body: { gameId: 'pausa', date: DAY } })).body as { id: string };
    const fromBen = (await h.req('POST', '/api/challenges', { cookie: ben, body: { gameId: 'pausa', date: DAY } })).body as { id: string };
    const page = (await h.req('GET', '/api/challenges', { cookie: ana })).body as { items: { id: string }[] };
    expect(page.items.map((c) => c.id)).toEqual([fromBen.id]);
    const after = await h.req('GET', `/api/challenges?limit=1&cursor=${encodeCursor(page.items[0] as { id: string; createdAt: string })}`, { cookie: ana });
    expect((after.body as { items: unknown[] }).items).toEqual([]);
    expect((await h.req('POST', `/api/challenges/${fromDan.id}/start`, { cookie: ana })).status).toBe(404);
    expect((await h.req('POST', `/api/challenges/${fromDan.id}/respond`, { cookie: ana, body: { solved: false } })).status).toBe(404);
    expect((await h.req('POST', `/api/challenges/${fromBen.id}/start`, { cookie: ana })).status).toBe(200);
  });

  it('sans cercle (ancien Orqea) : toute l’équipe, comme avant', async () => {
    h.orqea.addUser('tok-ana', { user: ANA, board: SPACE });
    expect(await board(await h.login('tok-ana'))).toEqual(['u-ana', 'u-ben', 'u-cle', 'u-dan']);
  });
});

describe('circleIds et stockage du cercle', () => {
  it('soi en tête, sans doublon ; null sans cercle', () => {
    expect(circleIds({ user: ANA, board: SPACE, circle: [BEN, ANA, BEN] })).toEqual(['u-ana', 'u-ben']);
    expect(circleIds({ user: ANA, board: SPACE })).toBeNull();
  });

  it('une session relue rend son cercle ; une revalidation sans cercle l’efface', () => {
    const store = new Store(':memory:');
    const base = { idHash: 'h', userId: 'u-ana', displayName: 'Ana', teamId: 'orqea', teamName: 'Orqea', sealedToken: 's', expiresAt: 10, lastValidatedAt: 0 };
    store.createSession({ ...base, circle: ['u-ana', 'u-ben'] }, 0);
    expect(store.getSession('h', 0)?.circle).toEqual(['u-ana', 'u-ben']);
    store.markSessionValidated('h', 1, 'Ana');
    expect(store.getSession('h', 0)?.circle).toBeNull();
    store.close();
  });
});
