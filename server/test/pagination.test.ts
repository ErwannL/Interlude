import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { encodeCursor } from '../src/app.js';
import { startHarness, T0, type Harness } from './harness.js';

const DAY = '2026-12-09';
const chal = () => ({ gameId: 'pausa', date: DAY });

interface Item {
  id: string;
  createdAt: string;
  from: { id: string };
}
interface Page {
  items: Item[];
  nextCursor: string | null;
}

let h: Harness;
let alice: string;
let bob: string;
let carol: string;
/** Ids de défis par équipe, dans l'ordre de création. */
const team1: string[] = [];
const team2: string[] = [];

const list = async (cookie: string, qs = ''): Promise<{ status: number; body: Page }> => {
  const r = await h.req('GET', `/api/challenges${qs}`, { cookie });
  return { status: r.status, body: r.body as Page };
};

beforeAll(async () => {
  h = await startHarness();
  alice = await h.login('tok-alice');
  bob = await h.login('tok-bob');
  carol = await h.login('tok-carol');
  const ALICE = { id: 'u-alice', displayName: 'Alice' };
  const BOB = { id: 'u-bob', displayName: 'Bob' };
  const CAROL = { id: 'u-carol', displayName: 'Carol' };
  for (const [u, t] of [[ALICE, 'b1'], [BOB, 'b1'], [CAROL, 'b2']] as const) h.seedSolved(u, t, 'pausa', DAY);
  // 40 défis pour l'équipe 1 (alice/bob), plusieurs par milliseconde pour exercer le départage par id ; 6 pour l'équipe 2.
  for (let i = 0; i < 40; i++) {
    h.clock.t = T0 + Math.floor(i / 4) * 1000;
    const r = await h.req('POST', '/api/challenges', { cookie: i % 2 ? alice : bob, body: chal() });
    team1.push((r.body as { id: string }).id);
  }
  for (let i = 0; i < 6; i++) {
    h.clock.t = T0 + 5000 + i * 1000; // au milieu de la plage de l'équipe 1
    const r = await h.req('POST', '/api/challenges', { cookie: carol, body: chal() });
    team2.push((r.body as { id: string }).id);
  }
});
afterAll(async () => {
  await h.close();
});

describe('GET /api/challenges : pagination par curseur', () => {
  it('renvoie 20 éléments par défaut avec un curseur opaque', async () => {
    const r = await list(alice);
    expect(r.status).toBe(200);
    expect(r.body.items).toHaveLength(20);
    expect(r.body.nextCursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Object.keys(r.body).sort()).toEqual(['items', 'nextCursor']);
  });

  it('parcourt tout sans doublon ni trou, ordre (createdAt, id) décroissant, nextCursor null à la fin', async () => {
    const seen: Item[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const r: { body: Page } = await list(alice, `?limit=7${cursor ? `&cursor=${cursor}` : ''}`);
      expect(r.body.items.length).toBeLessThanOrEqual(7);
      seen.push(...r.body.items);
      cursor = r.body.nextCursor;
      pages++;
    } while (cursor && pages < 20);
    expect(pages).toBe(6);
    expect(cursor).toBeNull();
    expect(new Set(seen.map((x) => x.id))).toEqual(new Set(team1));
    expect(seen).toHaveLength(40);
    const keys = seen.map((x) => `${x.createdAt}|${x.id}`);
    expect(keys).toEqual([...keys].sort().reverse());
  });

  it('page exactement pleine : pas de curseur superflu', async () => {
    const r = await list(bob, '?limit=40');
    expect(r.body.items).toHaveLength(40);
    expect(r.body.nextCursor).toBeNull();
  });

  it('borne limit entre 1 et 50', async () => {
    expect((await list(alice, '?limit=1')).body.items).toHaveLength(1);
    expect((await list(alice, '?limit=50')).status).toBe(200);
    for (const bad of ['0', '51', '-1', 'abc', '1.5', '', '1e1', '9999']) {
      expect((await list(alice, `?limit=${bad}`)).status, bad).toBe(400);
    }
  });

  it('IDOR page 2 : un curseur fabriqué depuis un défi d\'une autre équipe ne livre que des éléments de son équipe', async () => {
    const foreign = (await h.req('GET', '/api/challenges', { cookie: carol })).body as Page;
    const foreignItem = foreign.items[2] as Item;
    const cursor = encodeCursor({ createdAt: foreignItem.createdAt, id: foreignItem.id });
    const r = await list(alice, `?cursor=${cursor}&limit=50`);
    expect(r.status).toBe(200);
    expect(r.body.items.length).toBeGreaterThan(0);
    for (const it of r.body.items) {
      expect(team1).toContain(it.id);
      expect(team2).not.toContain(it.id);
      expect(it.createdAt <= foreignItem.createdAt).toBe(true);
    }
    expect(JSON.stringify(r.body)).not.toContain('u-carol');
    // Et réciproquement : un curseur de l'équipe 1 appliqué par Carol n'expose rien de l'équipe 1.
    const own = (await list(alice)).body.items[5] as Item;
    const back = await list(carol, `?cursor=${encodeCursor({ createdAt: own.createdAt, id: own.id })}&limit=50`);
    expect(back.status).toBe(200);
    for (const it of back.body.items) expect(team2).toContain(it.id);
    expect(back.body.nextCursor).toBeNull();
  });

  it('un curseur sur un id inexistant reste borné à l\'équipe', async () => {
    const cursor = encodeCursor({ createdAt: new Date(T0 + 99_000).toISOString(), id: '00000000-0000-0000-0000-000000000000' });
    const r = await list(bob, `?cursor=${cursor}&limit=50`);
    expect(r.body.items).toHaveLength(40);
    expect(r.body.items.every((x) => team1.includes(x.id))).toBe(true);
  });

  it('refuse (400) un curseur falsifié', async () => {
    const b64 = (v: unknown): string => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
    const good = { createdAt: new Date(T0).toISOString(), id: '11111111-1111-1111-1111-111111111111' };
    const bads = [
      'n\'importe-quoi!',
      'AAAA',
      b64('pas du json'),
      b64({ createdAt: good.createdAt }),
      b64({ id: good.id }),
      b64({ ...good, extra: 1 }),
      b64({ ...good, createdAt: 'hier' }),
      b64({ ...good, createdAt: "2026-12-09T12:00:00Z' OR 1=1 --" }),
      b64({ ...good, id: "x' OR '1'='1" }),
      b64({ ...good, id: 42 }),
      b64([good.createdAt, good.id]),
      b64(null),
      encodeCursor(good).slice(0, -3),
      encodeCursor(good) + '!',
      'A'.repeat(500),
    ];
    for (const c of bads) {
      const r = await h.req('GET', `/api/challenges?cursor=${encodeURIComponent(c)}`, { cookie: alice });
      expect(r.status, c.slice(0, 40)).toBe(400);
      expect((r.body as { error: string }).error).toBe('invalid_input');
    }
    expect((await list(alice, '?cursor=')).status).toBe(400);
    expect((await list(alice, `?cursor=${encodeCursor(good)}&cursor=${encodeCursor(good)}`)).status).toBe(200);
    expect((await h.req('GET', '/api/challenges?foo=1&teamId=b2', { cookie: alice })).status).toBe(200);
  });

  it('exige toujours une session', async () => {
    expect((await h.req('GET', '/api/challenges')).status).toBe(401);
    expect((await h.req('GET', '/api/challenges?cursor=zzz')).status).toBe(401);
  });
});
