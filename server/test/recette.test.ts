import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig, parsePrivateHosts } from '../src/config.js';
import { startHarness, type Harness } from './harness.js';
import { play } from './play.js';

const DAY = '2026-12-09';
const result = (over: Record<string, unknown> = {}) => ({ gameId: 'pausa', date: DAY, timeMs: 60_000, moves: 20, solved: true, ...over });
const chal = (over: Record<string, unknown> = {}) => ({ gameId: 'pausa', date: DAY, ...over });

let h: Harness;
let alice: string;
let bob: string;
let carol: string;

beforeAll(async () => {
  h = await startHarness();
  alice = await h.login('tok-alice');
  bob = await h.login('tok-bob');
  carol = await h.login('tok-carol');
});
afterAll(async () => {
  await h.close();
});

describe('recette : cloisonnement par équipe (IDOR)', () => {
  it('ignore tout paramètre d\'équipe injecté en query, en corps ou en en-tête', async () => {
    await play(h, alice, { gameId: 'focus' });
    await h.req('POST', '/api/feed', { cookie: alice, body: { text: 'secret équipe 1' } });
    await h.req('POST', '/api/challenges', { cookie: alice, body: chal({ gameId: 'focus' }) });
    for (const extra of ['&team=b1', '&teamId=b1', '&team_id=b1', '&team[]=b1', '&__proto__=b1']) {
      const lb = await h.req('GET', `/api/leaderboard?game=focus&date=${DAY}${extra}`, { cookie: carol, headers: { 'X-Team-Id': 'b1' } });
      expect(lb.status).toBe(200);
      expect(lb.body).toEqual([]);
    }
    for (const route of ['/api/feed?team=b1&teamId=b1', '/api/challenges?team=b1&teamId=b1', '/api/streaks?team=b1&userId=u-alice']) {
      const r = await h.req('GET', route, { cookie: carol, headers: { 'X-Team-Id': 'b1' } });
      expect(r.status).toBe(200);
      expect(r.text).not.toContain('u-alice');
      expect(r.text).not.toContain('secret équipe 1');
    }
    for (const [route, body] of [
      ['/api/results', result({ teamId: 'b1' })],
      ['/api/results', result({ userId: 'u-alice' })],
      ['/api/feed', { text: 'x', teamId: 'b1' }],
      ['/api/challenges', chal({ teamId: 'b1' })],
    ] as const) {
      expect((await h.req('POST', route, { cookie: carol, body })).status, route).toBe(400);
    }
  });

  it('ne laisse pas répondre à un défi d\'une autre équipe, ni le voir', async () => {
    h.seedSolved({ id: 'u-alice', displayName: 'Alice' }, 'b1', 'pausa', DAY);
    const c = (await h.req('POST', '/api/challenges', { cookie: alice, body: chal() })).body as { id: string };
    const r = await h.req('POST', `/api/challenges/${c.id}/respond`, { cookie: carol, body: { timeMs: 1, moves: 1, solved: true } });
    expect(r.status).toBe(404);
    const list = ((await h.req('GET', '/api/challenges', { cookie: bob })).body as { items: { id: string; status: string }[] }).items;
    expect(list.find((x) => x.id === c.id)?.status).toBe('pending');
    expect((await h.req('GET', '/api/challenges', { cookie: carol })).text).not.toContain(c.id);
  });
});

describe('recette : croissance des écritures', () => {
  it('borne le nombre de défis conservés par joueur sans évincer ceux des autres', async () => {
    h.orqea.addUser('tok-dave', { user: { id: 'u-dave', displayName: 'Dave' }, board: { id: 'b1', name: 'Équipe 1' } });
    const dave = await h.login('tok-dave');
    h.seedSolved({ id: 'u-dave', displayName: 'Dave' }, 'b1', 'pausa', DAY);
    h.seedSolved({ id: 'u-alice', displayName: 'Alice' }, 'b1', 'pausa', DAY);
    for (let i = 0; i < 80; i++) {
      expect((await h.req('POST', '/api/challenges', { cookie: dave, body: chal() })).status).toBe(201);
    }
    expect(h.store.exportUser('u-dave').challengesSent.length).toBeLessThanOrEqual(50);
    expect(h.store.exportUser('u-alice').challengesSent.length).toBeGreaterThan(0);
  });

  it('un joueur ne peut pas vider le fil de toute l\'équipe', async () => {
    await h.req('POST', '/api/feed', { cookie: bob, body: { text: 'message de Bob' } });
    for (let i = 0; i < 250; i++) await h.req('POST', '/api/feed', { cookie: alice, body: { text: `spam ${i}` } });
    const items = (await h.req('GET', '/api/feed', { cookie: bob })).body as { text: string }[];
    expect(items.some((x) => x.text === 'message de Bob')).toBe(true);
  });
});

describe('recette : RGPD multi-équipes', () => {
  it('exporte puis supprime les données du joueur dans toutes ses équipes', async () => {
    h.orqea.addUser('tok-fay-1', { user: { id: 'u-fay', displayName: 'Fay' }, board: { id: 'b8', name: 'Équipe 8' } });
    h.orqea.addUser('tok-fay-2', { user: { id: 'u-fay', displayName: 'Fay' }, board: { id: 'b9', name: 'Équipe 9' } });
    const f1 = await h.login('tok-fay-1');
    const f2 = await h.login('tok-fay-2');
    await play(h, f1, { gameId: 'sprint' });
    await play(h, f2, { gameId: 'sprint' });
    await h.req('POST', '/api/feed', { cookie: f2, body: { text: 'équipe 9' } });
    h.seedSolved({ id: 'u-fay', displayName: 'Fay' }, 'b9', 'pausa', DAY);
    await h.req('POST', '/api/challenges', { cookie: f2, body: chal() });

    const exp = (await h.req('GET', '/api/me/export', { cookie: f1 })).body as { results: unknown[]; feed: unknown[]; challengesSent: unknown[] };
    expect(exp.results).toHaveLength(3);
    expect(exp.feed).toHaveLength(1);
    expect(exp.challengesSent).toHaveLength(1);

    expect((await h.req('DELETE', '/api/me', { cookie: f1 })).status).toBe(204);
    expect((await h.req('GET', '/api/me', { cookie: f2 })).status).toBe(401);
    const left = h.store.exportUser('u-fay');
    expect(left.results).toEqual([]);
    expect(left.feed).toEqual([]);
    expect(left.challengesSent).toEqual([]);
  });
});

describe('recette : configuration', () => {
  const base = { SESSION_SECRET: 's'.repeat(32) };
  it('refuse un ORQEA_API_URL en clair hors boucle locale (le jeton partirait non chiffré)', () => {
    expect(() => loadConfig({ ...base, ORQEA_API_URL: 'http://api.orqea.example' })).toThrow();
    expect(() => loadConfig({ ...base, ORQEA_API_URL: 'http://127.0.0.1:4177' })).not.toThrow();
    expect(() => loadConfig({ ...base, ORQEA_API_URL: 'http://localhost:4177' })).not.toThrow();
    expect(() => loadConfig({ ...base, ORQEA_API_URL: 'https://api.orqea.example' })).not.toThrow();
  });

  it('admet HTTP vers un hôte du réseau Docker privé déclaré, et lui seul', () => {
    const url = 'http://orqea_backend:5001';
    expect(() => loadConfig({ ...base, ORQEA_API_URL: url })).toThrow();
    expect(() => loadConfig({ ...base, ORQEA_API_URL: url, ORQEA_API_PRIVATE_HOSTS: 'orqea_backend' })).not.toThrow();
    expect(() =>
      loadConfig({ ...base, ORQEA_API_URL: url, ORQEA_API_PRIVATE_HOSTS: 'autre, Orqea_Backend' }),
    ).not.toThrow();
    expect(() => loadConfig({ ...base, ORQEA_API_URL: url, ORQEA_API_PRIVATE_HOSTS: 'autre' })).toThrow();
    expect(() => loadConfig({ ...base, ORQEA_API_URL: url, ORQEA_API_PRIVATE_HOSTS: '  ' })).toThrow();
  });

  it('refuse un nom de domaine (avec un point) dans ORQEA_API_PRIVATE_HOSTS', () => {
    expect(() =>
      loadConfig({ ...base, ORQEA_API_URL: 'http://api.orqea.example', ORQEA_API_PRIVATE_HOSTS: 'api.orqea.example' }),
    ).toThrow(/PRIVATE_HOSTS/);
    expect(parsePrivateHosts(undefined)).toEqual([]);
    expect(parsePrivateHosts('a,b c')).toEqual(['a', 'b', 'c']);
  });
});
