import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { Store } from '../src/db.js';
import { createOrqeaClient } from '../src/orqea.js';
import { NOTICE_VERSION } from '../src/consent.js';
import { readFileSync, readdirSync } from 'node:fs';
import { request } from 'node:http';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness } from './harness.js';
import { play, playChallenge, solutionOf } from './play.js';

const DAY = '2026-12-09';
const result = (over: Record<string, unknown> = {}) => ({ gameId: 'pausa', date: DAY, timeMs: 60_000, moves: 20, solved: true, ...over });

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

/** Concatène tous les fichiers de la base (db, wal, shm) : le jeton Orqea ne doit apparaître nulle part. */
function dbBytes(): string {
  const dir = path.dirname(h.dbPath);
  return readdirSync(dir)
    .map((f) => readFileSync(path.join(dir, f)).toString('latin1'))
    .join('');
}

describe('santé, en-têtes et statique', () => {
  it('GET /health', async () => {
    const r = await h.req('GET', '/health');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
  });

  it('pose les en-têtes de sécurité', async () => {
    const r = await h.req('GET', '/', { cookie: alice });
    expect(r.status).toBe(200);
    expect(r.text).toContain('Interlude');
    const csp = r.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'self' https://app.orqea.example");
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    const api = await h.req('GET', '/api/me');
    expect(api.headers.get('x-content-type-options')).toBe('nosniff');
    expect(api.headers.get('cache-control')).toBe('no-store');
  });

  it('sert les assets avec le bon type et un cache long', async () => {
    const r = await h.req('GET', '/assets/app-abcdef12.js', { cookie: alice });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/javascript');
    expect(r.headers.get('cache-control')).toContain('immutable');
    expect((await h.req('GET', '/nope.js', { cookie: alice })).status).toBe(404);
    expect((await h.req('POST', '/', { body: {} })).status).toBe(405);
  });

  function raw(p: string): Promise<{ status: number; body: string }> {
    return new Promise((resolve, reject) => {
      const u = new URL(h.base);
      const r = request({ host: u.hostname, port: u.port, path: p, method: 'GET', headers: { Cookie: alice } }, (res) => {
        let body = '';
        res.on('data', (c: Buffer) => (body += c.toString()));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      });
      r.on('error', reject);
      r.end();
    });
  }

  it.each([
    '/../secret.txt',
    '/..%2fsecret.txt',
    '/%2e%2e/secret.txt',
    '/%2e%2e%2fsecret.txt',
    '/assets/..%2f..%2fsecret.txt',
    '/assets/../../secret.txt',
    '/..\\secret.txt',
    '/%00',
    '/.env',
    '/%2eenv',
  ])('bloque la traversée de chemin %s', async (p) => {
    const r = await raw(p);
    expect(r.status).toBe(404);
    expect(r.body).not.toContain('TOP-SECRET');
    expect(r.body).not.toContain('HIDDEN');
  });
});

describe('session', () => {
  it('crée une session : cookie durci, jeton absent de la réponse', async () => {
    const r = await h.req('POST', '/api/session', { body: { orqeaToken: 'tok-alice' } });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({
      user: { id: 'u-alice', displayName: 'Alice' },
      team: { id: 'b1', name: 'Équipe 1' },
      consent: { version: NOTICE_VERSION, accepted: true }, // acceptée par la connexion de test (déjà acceptée)
    });
    const cookie = r.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^interlude_sid=[A-Za-z0-9_-]{43};/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/');
    expect(cookie).not.toContain('Secure'); // COOKIE_SECURE=false dans ce harnais
    expect(r.text).not.toContain('tok-alice');
    expect(cookie).not.toContain('tok-alice');
  });

  it('ajoute Secure par défaut', async () => {
    const secure = await startHarness({ cookieSecure: true });
    try {
      const r = await secure.req('POST', '/api/session', { body: { orqeaToken: 'tok-alice' } });
      expect(r.headers.get('set-cookie')).toContain('; Secure');
    } finally {
      await secure.close();
    }
  });

  it('appelle Orqea avec le jeton en Bearer', async () => {
    const last = h.orqea.calls.filter((c) => c.route === '/api/apps/interlude/me').pop();
    expect(last?.auth).toMatch(/^Bearer tok-/);
  });

  it('refuse un mauvais jeton (401) sans créer de session', async () => {
    const r = await h.req('POST', '/api/session', { body: { orqeaToken: 'tok-inconnu' } });
    expect(r.status).toBe(401);
    expect(r.headers.get('set-cookie')).toBeNull();
    expect(r.text).not.toContain('tok-inconnu');
  });

  it('renvoie 502 si Orqea est en panne ou répond n\'importe quoi', async () => {
    h.orqea.forceStatus(500);
    expect((await h.req('POST', '/api/session', { body: { orqeaToken: 'tok-alice' } })).status).toBe(502);
    h.orqea.forceStatus(null);
    h.orqea.addUser('tok-bad', { user: { id: '', displayName: 'x' }, board: { id: 'b', name: 'n' } });
    expect((await h.req('POST', '/api/session', { body: { orqeaToken: 'tok-bad' } })).status).toBe(502);
    for (const [tok, id] of [['tok-ctl', 'a\u0000b'], ['tok-nl', 'a\nb'], ['tok-long', 'x'.repeat(129)]] as const) {
      h.orqea.addUser(tok, { user: { id, displayName: 'x' }, board: { id: 'b', name: 'n' } });
      expect((await h.req('POST', '/api/session', { body: { orqeaToken: tok } })).status).toBe(502);
    }
  });

  it('refuse un jeton hors charset ou trop long (400 invalid_input) sans appeler Orqea', async () => {
    for (const tok of ['a b', 'tok\nx', 'tok"x', 'é', 'x'.repeat(8193), '']) {
      const r = await h.req('POST', '/api/session', { body: { orqeaToken: tok } });
      expect(r.status, JSON.stringify(tok.slice(0, 12))).toBe(400);
      expect(r.body).toEqual({ error: 'invalid_input' });
    }
    expect((await h.req('POST', '/api/session', { body: { orqeaToken: 'x'.repeat(8192) } })).status).toBe(401);
  });

  it('accepte un identifiant Orqea de type e-mail, UUID ou unicode', async () => {
    for (const [tok, id] of [['tok-mail', 'léa+x@exemple.fr'], ['tok-uuid', '3f2b8c1e-9a4d-4e7b-8c55-0d1e2f3a4b5c'], ['tok-uni', '玩家 Zoé']] as const) {
      h.orqea.addUser(tok, { user: { id, displayName: 'x' }, board: { id: 'b', name: 'n' } });
      const r = await h.req('POST', '/api/session', { body: { orqeaToken: tok } });
      expect(r.status).toBe(201);
      expect((r.body as { user: { id: string } }).user.id).toBe(id);
    }
  });

  it('coupe l\'appel Orqea après le délai', async () => {
    const slow = await startHarness({ orqeaTimeoutMs: 150 });
    try {
      slow.orqea.setDelay(1500);
      const t = Date.now();
      const r = await slow.req('POST', '/api/session', { body: { orqeaToken: 'tok-alice' } });
      expect(r.status).toBe(502);
      expect(Date.now() - t).toBeLessThan(1200);
    } finally {
      await slow.close();
    }
  });

  it('GET /api/me : 401 sans cookie, user et team avec', async () => {
    expect((await h.req('GET', '/api/me')).status).toBe(401);
    expect((await h.req('GET', '/api/me', { cookie: 'interlude_sid=' + 'a'.repeat(43) })).status).toBe(401);
    const r = await h.req('GET', '/api/me', { cookie: alice });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      user: { id: 'u-alice', displayName: 'Alice' },
      team: { id: 'b1', name: 'Équipe 1' },
      consent: { version: NOTICE_VERSION, accepted: true },
    });
  });

  it('DELETE /api/session déconnecte', async () => {
    const c = await h.login('tok-alice');
    expect((await h.req('GET', '/api/me', { cookie: c })).status).toBe(200);
    const out = await h.req('DELETE', '/api/session', { cookie: c });
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await h.req('GET', '/api/me', { cookie: c })).status).toBe(401);
  });

  it('expire après 12 h', async () => {
    const c = await h.login('tok-alice');
    h.clock.t += 12 * 3_600_000 + 1;
    expect((await h.req('GET', '/api/me', { cookie: c })).status).toBe(401);
    h.clock.t -= 12 * 3_600_000 + 1;
  });

  it('le jeton Orqea n\'est ni dans la base, ni dans les journaux, ni dans une réponse', async () => {
    h.orqea.setAgents({ tasks: [], done: [] });
    await h.req('GET', '/api/agents', { cookie: alice });
    await h.req('GET', '/api/me/export', { cookie: alice });
    const bytes = dbBytes();
    expect(bytes).not.toContain('tok-alice');
    expect(bytes).not.toContain('tok-bob');
    expect(h.logs.join('\n')).not.toContain('tok-');
    expect(h.logs.join('\n')).not.toContain('interlude_sid');
    expect(h.logs.length).toBeGreaterThan(0);
    // L'identifiant de session brut n'est pas en base non plus (haché).
    expect(bytes).not.toContain(alice.split('=')[1] ?? 'x');
  });
});

describe('CSRF et entrées', () => {
  it('exige X-Interlude: 1 sur les requêtes mutantes', async () => {
    expect((await h.req('POST', '/api/session', { body: { orqeaToken: 'tok-alice' }, csrf: false })).status).toBe(403);
    expect((await h.req('POST', '/api/results', { cookie: alice, body: result(), csrf: false })).status).toBe(403);
    expect((await h.req('DELETE', '/api/session', { cookie: alice, csrf: false })).status).toBe(403);
  });

  it('exige du JSON et borne la taille du corps à 16 Ko', async () => {
    const wrongType = await h.req('POST', '/api/feed', { cookie: alice, raw: '{"text":"x"}', headers: { 'Content-Type': 'text/plain' } });
    expect(wrongType.status).toBe(415);
    const big = await h.req('POST', '/api/feed', { cookie: alice, body: { text: 'a'.repeat(20_000) } });
    expect(big.status).toBe(413);
    expect((await h.req('POST', '/api/feed', { cookie: alice, raw: '{nope' })).status).toBe(400);
    expect((await h.req('POST', '/api/feed', { cookie: alice, raw: '' })).status).toBe(400);
  });

  it('rejette les résultats invalides', async () => {
    const bad: Record<string, unknown>[] = [
      result({ gameId: 'inconnu' }),
      result({ gameId: '../x' }),
      result({ date: '2026-13-01' }),
      result({ date: '2026-12-9' }),
      result({ date: '2020-01-01' }), // trop ancien
      result({ date: '2027-01-01' }), // trop dans le futur
      result({ timeMs: -1 }),
      result({ timeMs: 24 * 3_600_000 + 1 }),
      result({ timeMs: 1.5 }),
      result({ moves: 100_001 }),
      result({ moves: '3' }),
      result({ solved: 'oui' }),
      { ...result(), player: { id: 'u-bob', displayName: 'Bob' } }, // champ inconnu (usurpation)
      { gameId: 'pausa' },
    ];
    for (const b of bad) {
      const r = await h.req('POST', '/api/results', { cookie: alice, body: b });
      expect(r.status, JSON.stringify(b)).toBe(400);
    }
    expect((await h.req('POST', '/api/results', { cookie: alice, body: [1] })).status).toBe(400);
  });

  it('rejette les paramètres de classement invalides', async () => {
    expect((await h.req('GET', '/api/leaderboard?game=zzz&date=' + DAY, { cookie: alice })).status).toBe(400);
    expect((await h.req('GET', '/api/leaderboard?game=pausa&date=demain', { cookie: alice })).status).toBe(400);
    expect((await h.req('GET', '/api/leaderboard', { cookie: alice })).status).toBe(400);
    expect((await h.req('GET', '/api/leaderboard?game=pausa%27%20OR%201=1&date=' + DAY, { cookie: alice })).status).toBe(400);
  });

  it('requiert une session sur toutes les routes de données (compte Orqea obligatoire)', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    const routes = [
      ['GET', '/api/me'],
      ['DELETE', '/api/me'],
      ['GET', '/api/me/export'],
      ['POST', '/api/results'],
      ['GET', '/api/leaderboard?game=pausa&date=' + DAY],
      ['GET', '/api/streaks'],
      ['GET', '/api/feed'],
      ['POST', '/api/feed'],
      ['GET', '/api/challenges'],
      ['POST', '/api/challenges'],
      ['POST', `/api/challenges/${id}/start`],
      ['POST', `/api/challenges/${id}/respond`],
      ['GET', '/api/agents'],
      ['POST', '/api/puzzles/pausa/start'],
      ['POST', '/api/puzzles/entracte/start'],
      ['POST', '/api/puzzles/inconnu/start'],
      ['GET', '/api/inconnu'],
    ] as const;
    for (const [m, p] of routes) {
      const body = m === 'POST' ? { body: {} } : {};
      const r = await h.req(m, p, body);
      expect(r.status, `${m} ${p}`).toBe(401);
      expect(r.body, `${m} ${p}`).toEqual({ error: 'unauthenticated' });
      // Un cookie bien formé mais inconnu ne vaut pas session.
      expect((await h.req(m, p, { ...body, cookie: 'interlude_sid=' + 'a'.repeat(43) })).status, `${m} ${p} (cookie inconnu)`).toBe(401);
    }
    expect((await h.req('GET', '/api/inconnu', { cookie: alice })).status).toBe(404);
  });

  it('reste public : /health et POST /api/session (qui exige un jeton Orqea valide)', async () => {
    expect((await h.req('GET', '/health')).status).toBe(200);
    expect((await h.req('POST', '/api/session', { body: { orqeaToken: 'faux' } })).status).toBe(401);
  });
});

describe('résultats et classement', () => {
  it('classe résolus > temps > coups, par équipe', async () => {
    // Le temps est mesuré par le serveur (les valeurs du client sont ignorées) : Bob, plus rapide, passe devant.
    await play(h, alice, { gameId: 'entracte', elapsedMs: 50_000, moves: 300 });
    await play(h, bob, { gameId: 'entracte', elapsedMs: 40_000, moves: 200 });
    // Carol est dans une autre équipe : invisible.
    await play(h, carol, { gameId: 'entracte', elapsedMs: 20_000 });
    const lb = await h.req('GET', `/api/leaderboard?game=entracte&date=${DAY}`, { cookie: alice });
    expect(lb.status).toBe(200);
    const entries = lb.body as { player: { id: string }; solved: boolean }[];
    expect(entries.map((e) => e.player.id)).toEqual(['u-bob', 'u-alice']);

    const carolBoard = await h.req('GET', `/api/leaderboard?game=entracte&date=${DAY}`, { cookie: carol });
    expect((carolBoard.body as unknown[]).length).toBe(1);
  });

  it('place les non résolus après les résolus, même plus rapides', async () => {
    await play(h, alice, { gameId: 'focus', elapsedMs: 100, moves: 1, solved: false });
    await play(h, bob, { gameId: 'focus', elapsedMs: 900_000, moves: 99, solved: true });
    const lb = await h.req('GET', `/api/leaderboard?game=focus&date=${DAY}`, { cookie: bob });
    expect((lb.body as { player: { id: string } }[]).map((e) => e.player.id)).toEqual(['u-bob', 'u-alice']);
  });

  it('un seul résultat par joueur, jeu et jour : le premier compte', async () => {
    const first = await play(h, alice, { gameId: 'relais', elapsedMs: 80_000 });
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ accepted: true });
    const second = await play(h, alice, { gameId: 'relais', elapsedMs: 40_000 });
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ accepted: false });
    const lb = await h.req('GET', `/api/leaderboard?game=relais&date=${DAY}`, { cookie: alice });
    const chain = (solutionOf('relais', DAY) as { chain: string[] }).chain;
    expect(lb.body).toEqual([{ player: { id: 'u-alice', displayName: 'Alice' }, timeMs: 80_000, moves: chain.length - 1, solved: true }]);
  });

  it('calcule les séries', async () => {
    // Alice a résolu le 9 ; ajoute le 8 et le 7.
    await play(h, alice, { gameId: 'sprint', date: '2026-12-08' });
    await play(h, alice, { gameId: 'sprint', date: '2026-12-07' });
    const r = await h.req('GET', '/api/streaks', { cookie: alice });
    expect(r.body).toEqual({ current: 3, best: 3 });
  });
});

describe('fil d\'équipe', () => {
  it('publie, nettoie et isole par équipe', async () => {
    const p = await h.req('POST', '/api/feed', { cookie: alice, body: { text: '  Pausa\u0000 résolu \n en 1:00  ' } });
    expect(p.status).toBe(201);
    expect((await h.req('POST', '/api/feed', { cookie: alice, body: { text: '   ' } })).status).toBe(400);
    expect((await h.req('POST', '/api/feed', { cookie: alice, body: { text: 'x', extra: 1 } })).status).toBe(400);
    const list = await h.req('GET', '/api/feed', { cookie: bob });
    const items = list.body as { text: string; player: { id: string } }[];
    expect(items[0]?.text).toBe('Pausa résolu en 1:00');
    expect(items[0]?.player.id).toBe('u-alice');
    expect(((await h.req('GET', '/api/feed', { cookie: carol })).body as unknown[]).length).toBe(0);
  });
});

describe('défis', () => {
  const input = { gameId: 'pausa', date: DAY, toName: 'Bob' };
  const ALICE = { id: 'u-alice', displayName: 'Alice' };

  it('crée (cible = résultat vérifié de l\'auteur), liste, répond une seule fois', async () => {
    h.seedSolved(ALICE, 'b1', 'pausa', DAY, 60_000, 20);
    const created = await h.req('POST', '/api/challenges', { cookie: alice, body: { ...input, target: { timeMs: 1, moves: 1 } } });
    expect(created.status).toBe(201);
    const c = created.body as { id: string; status: string; from: { id: string }; target: unknown };
    expect(c.status).toBe('pending');
    expect(c.from.id).toBe('u-alice');
    // Le score déclaré est ignoré : la cible est le résultat stocké.
    expect(c.target).toEqual({ timeMs: h.store.getResult('b1', 'u-alice', 'pausa', DAY)?.timeMs, moves: h.store.getResult('b1', 'u-alice', 'pausa', DAY)?.moves });

    const list = await h.req('GET', '/api/challenges', { cookie: bob });
    expect((list.body as { items: { id: string }[] }).items.some((x) => x.id === c.id)).toBe(true);
    expect(((await h.req('GET', '/api/challenges', { cookie: carol })).body as { items: unknown[] }).items.length).toBe(0);

    const ok = { timeMs: 1, moves: 1, solved: true };
    expect((await h.req('POST', `/api/challenges/${c.id}/respond`, { cookie: alice, body: ok })).status).toBe(403);
    expect((await h.req('POST', `/api/challenges/${c.id}/start`, { cookie: alice })).status).toBe(403);
    expect((await h.req('POST', `/api/challenges/${c.id}/respond`, { cookie: carol, body: ok })).status).toBe(404);
    expect((await h.req('POST', `/api/challenges/${c.id}/start`, { cookie: carol })).status).toBe(404);

    const won = await playChallenge(h, bob, { id: c.id, gameId: 'pausa', date: DAY }, { elapsedMs: 40_000 });
    expect(won.status).toBe(200);
    const body = won.body as { status: string; response: { timeMs: number; moves: number; solved: boolean } };
    expect(body.status).toBe('won');
    expect(body.response).toMatchObject({ timeMs: 40_000, solved: true });
    expect(body.response.moves).toBe((solutionOf('pausa', DAY) as { clicks: number[] }).clicks.length);
    expect((await h.req('POST', `/api/challenges/${c.id}/respond`, { cookie: bob, body: ok })).status).toBe(409);
    expect((await h.req('POST', `/api/challenges/${c.id}/start`, { cookie: bob })).status).toBe(409);
  });

  it('verdict perdu quand non résolu (le départ est exigé)', async () => {
    h.seedSolved(ALICE, 'b1', 'relais', DAY);
    const c = (await h.req('POST', '/api/challenges', { cookie: alice, body: { ...input, gameId: 'relais' } })).body as { id: string; gameId: string; date: string };
    const nos = await playChallenge(h, bob, c, { solved: false, skipStart: true });
    expect(nos, JSON.stringify(h.clock)).toEqual({ status: 422, body: { error: 'no_start' } });
    const r = await playChallenge(h, bob, c, { solved: false });
    expect((r.body as { status: string }).status).toBe('lost');
  });

  it('rejette les défis et réponses invalides', async () => {
    for (const b of [
      { ...input, gameId: 'x' },
      { ...input, date: 'hier' },
      { ...input, target: { timeMs: -5, moves: 1 } },
      { ...input, target: { timeMs: 5 } },
      { ...input, solution: [] },
      { ...input, from: { id: 'u-bob', displayName: 'Bob' } },
      { ...input, toName: '   ' },
    ]) {
      expect((await h.req('POST', '/api/challenges', { cookie: alice, body: b })).status, JSON.stringify(b)).toBe(400);
    }
    expect((await h.req('POST', '/api/challenges/pas-un-uuid/respond', { cookie: bob, body: { timeMs: 1, moves: 1, solved: true } })).status).toBe(400);
    expect((await h.req('POST', `/api/challenges/${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}/respond`, { cookie: bob, body: { timeMs: 1, moves: 1, solved: true } })).status).toBe(404);
  });
});

describe('agents (proxy Orqea)', () => {
  it('relaie les tâches avec le jeton descellé', async () => {
    const payload = {
      tasks: [{ id: 't1', title: 'Rédiger le brief', progress: 0.4 }],
      done: [{ taskId: 't0', title: 'Résumé', at: '2026-12-09T11:00:00Z' }],
    };
    h.orqea.setAgents(payload);
    const before = h.orqea.calls.length;
    const r = await h.req('GET', '/api/agents', { cookie: bob });
    expect(r.status).toBe(200);
    expect(r.body).toEqual(payload);
    expect(h.orqea.calls.slice(before).map((c) => [c.route, c.auth])).toEqual([['/api/apps/interlude/agents', 'Bearer tok-bob']]);
  });

  it('filtre les champs inconnus et rejette une réponse invalide (502)', async () => {
    h.orqea.setAgents({ tasks: [{ id: 't1', title: 'A', progress: 7 }], done: [] });
    expect((await h.req('GET', '/api/agents', { cookie: bob })).status).toBe(502);
    h.orqea.setAgents({ tasks: [{ id: 't1', title: 'A', progress: 1, secret: 'x' }], done: [], leak: 1 });
    const r = await h.req('GET', '/api/agents', { cookie: bob });
    expect(r.body).toEqual({ tasks: [{ id: 't1', title: 'A', progress: 1 }], done: [] });
  });

  it('401 et fin de session quand Orqea révoque le jeton', async () => {
    const c = await h.login('tok-carol');
    h.orqea.revoke('tok-carol');
    expect((await h.req('GET', '/api/agents', { cookie: c })).status).toBe(401);
    expect((await h.req('GET', '/api/me', { cookie: c })).status).toBe(401);
    h.orqea.addUser('tok-carol', { user: { id: 'u-carol', displayName: 'Carol' }, board: { id: 'b2', name: 'Équipe 2' } });
  });

  it('502 quand Orqea est indisponible', async () => {
    h.orqea.forceStatus(503);
    expect((await h.req('GET', '/api/agents', { cookie: bob })).status).toBe(502);
    h.orqea.forceStatus(null);
  });
});

describe('RGPD', () => {
  let dave: string;
  beforeAll(async () => {
    h.orqea.addUser('tok-dave', { user: { id: 'u-dave', displayName: 'Dave' }, board: { id: 'b3', name: 'Équipe 3' } });
    h.orqea.addUser('tok-erin', { user: { id: 'u-erin', displayName: 'Erin' }, board: { id: 'b3', name: 'Équipe 3' } });
    dave = await h.login('tok-dave');
  });

  it('exporte les données de l\'utilisateur seulement', async () => {
    const erin = await h.login('tok-erin');
    await play(h, dave, { gameId: 'cadence' });
    await play(h, erin, { gameId: 'cadence' });
    await h.req('POST', '/api/feed', { cookie: dave, body: { text: 'salut' } });
    const sent = (await h.req('POST', '/api/challenges', { cookie: dave, body: { gameId: 'cadence', date: DAY, target: { timeMs: 1, moves: 1 } } })).body as { id: string };
    const r = await h.req('GET', '/api/me/export', { cookie: dave });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toContain('attachment');
    const data = r.body as { user: { id: string }; results: unknown[]; feed: unknown[]; challengesSent: { id: string }[] };
    expect(data.user.id).toBe('u-dave');
    expect(data.results).toHaveLength(1);
    expect(data.feed).toHaveLength(1);
    expect(data.challengesSent.map((c) => c.id)).toEqual([sent.id]);
    expect(r.text).not.toContain('u-erin');
    expect(r.text).not.toContain('tok-');
  });

  it('supprime toutes les données et les sessions', async () => {
    const erin = await h.login('tok-erin');
    const challenge = (await h.req('POST', '/api/challenges', { cookie: erin, body: { gameId: 'cadence', date: DAY, target: { timeMs: 1, moves: 1 } } })).body as { id: string };
    await h.req('POST', `/api/challenges/${challenge.id}/respond`, { cookie: dave, body: { timeMs: 5, moves: 5, solved: true } });
    const dave2 = await h.login('tok-dave');

    const del = await h.req('DELETE', '/api/me', { cookie: dave });
    expect(del.status).toBe(204);
    expect((await h.req('GET', '/api/me', { cookie: dave })).status).toBe(401);
    expect((await h.req('GET', '/api/me', { cookie: dave2 })).status).toBe(401);

    // Erin voit toujours ses propres données, sans trace de Dave.
    const lb = await h.req('GET', `/api/leaderboard?game=cadence&date=${DAY}`, { cookie: erin });
    expect((lb.body as { player: { id: string } }[]).map((e) => e.player.id)).toEqual(['u-erin']);
    expect(((await h.req('GET', '/api/feed', { cookie: erin })).body as unknown[]).length).toBe(0);
    const challenges = ((await h.req('GET', '/api/challenges', { cookie: erin })).body as { items: { id: string; status: string; response?: unknown }[] }).items;
    expect(challenges.find((c) => c.id === challenge.id)).toMatchObject({ status: 'pending' });
    expect(challenges.find((c) => c.id === challenge.id)?.response).toBeUndefined();

    // Reconnexion : base vide pour Dave.
    const back = await h.login('tok-dave');
    const exp = (await h.req('GET', '/api/me/export', { cookie: back })).body as { results: unknown[]; feed: unknown[]; challengesSent: unknown[]; challengesAnswered: unknown[] };
    expect(exp.results).toEqual([]);
    expect(exp.feed).toEqual([]);
    expect(exp.challengesSent).toEqual([]);
    expect(exp.challengesAnswered).toEqual([]);
  });
});

describe('limitation de débit', () => {
  it('limite POST /api/session par IP (429 + Retry-After)', async () => {
    const limited = await startHarness({ rateLimitPerMin: 1000, sessionRateLimitPerMin: 3 });
    try {
      const codes: number[] = [];
      let retry: string | null = null;
      for (let i = 0; i < 5; i++) {
        const r = await limited.req('POST', '/api/session', { body: { orqeaToken: 'mauvais' } });
        codes.push(r.status);
        if (r.status === 429) retry = r.headers.get('retry-after');
      }
      expect(codes).toEqual([401, 401, 401, 429, 429]);
      expect(Number(retry)).toBeGreaterThan(0);
      limited.clock.t += 60_000;
      expect((await limited.req('POST', '/api/session', { body: { orqeaToken: 'mauvais' } })).status).toBe(401);
    } finally {
      await limited.close();
    }
  });

  it('deux instances sur la même base partagent la limite (429 + Retry-After), même après redémarrage', async () => {
    const a = await startHarness({ rateLimitPerMin: 1000, sessionRateLimitPerMin: 3 });
    let store2 = new Store(a.dbPath);
    let app2 = createApp({ config: a.config, store: store2, orqea: createOrqeaClient(a.orqea.url, a.config.orqeaTimeoutMs), now: () => a.clock.t, log: () => {} });
    try {
      await new Promise<void>((resolve) => app2.server.listen(0, '127.0.0.1', resolve));
      const base2 = `http://127.0.0.1:${(app2.server.address() as AddressInfo).port}`;
      const post = (base: string): Promise<Response> =>
        fetch(`${base}/api/session`, { method: 'POST', headers: { 'X-Interlude': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ orqeaToken: 'mauvais' }) });
      expect((await post(a.base)).status).toBe(401);
      expect((await post(base2)).status).toBe(401);
      expect((await post(a.base)).status).toBe(401);
      const r = await post(base2);
      expect(r.status).toBe(429);
      expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
      // Redémarrage de l'instance 2 : le compteur persiste.
      await app2.close();
      store2.close();
      store2 = new Store(a.dbPath);
      app2 = createApp({ config: a.config, store: store2, orqea: createOrqeaClient(a.orqea.url, a.config.orqeaTimeoutMs), now: () => a.clock.t, log: () => {} });
      await new Promise<void>((resolve) => app2.server.listen(0, '127.0.0.1', resolve));
      const base3 = `http://127.0.0.1:${(app2.server.address() as AddressInfo).port}`;
      expect((await post(base3)).status).toBe(429);
      a.clock.t += 60_000;
      expect((await post(base3)).status).toBe(401);
    } finally {
      await app2.close();
      store2.close();
      await a.close();
    }
  });

  it('limite les requêtes par utilisateur', async () => {
    const l = await startHarness({ userRateLimitPerMin: 3 });
    try {
      const cookie = await l.login('tok-alice', { consent: false });
      const codes: number[] = [];
      for (let i = 0; i < 5; i++) codes.push((await l.req('GET', '/api/me', { cookie })).status);
      expect(codes).toEqual([200, 200, 200, 429, 429]);
      // Un autre utilisateur n'est pas affecté.
      const bobCookie = await l.login('tok-bob', { consent: false });
      expect((await l.req('GET', '/api/me', { cookie: bobCookie })).status).toBe(200);
    } finally {
      await l.close();
    }
  });

  it('limite les requêtes par IP', async () => {
    const l = await startHarness({ rateLimitPerMin: 4 });
    try {
      const cookie = await l.login('tok-alice', { consent: false });
      const codes: number[] = [];
      for (let i = 0; i < 8; i++) codes.push((await l.req('GET', '/api/me', { cookie })).status);
      // La connexion a consommé 1 requête de la fenêtre de l'IP (limite 4).
      expect(codes.slice(0, 3)).toEqual([200, 200, 200]);
      expect(codes.slice(3).every((c) => c === 429)).toBe(true);
      const r = await l.req('GET', '/api/me', { cookie });
      expect(r.headers.get('retry-after')).not.toBeNull();
      // /health n'est jamais limité.
      expect((await l.req('GET', '/health')).status).toBe(200);
    } finally {
      await l.close();
    }
  });
});
