/** Information préalable, acceptation côté serveur et purge des comptes inactifs (RGPD, carte 276). */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NOTICE_VERSION } from '../src/consent.js';
import { startHarness, T0, type Harness } from './harness.js';

const DAY = 86_400_000;
let h: Harness;
beforeAll(async () => {
  h = await startHarness();
});
afterAll(async () => h.close());
afterEach(() => vi.useRealTimers());

const accept = (cookie: string, version: number = NOTICE_VERSION) => h.req('POST', '/api/consent', { cookie, body: { version } });

describe('acceptation de la notice', () => {
  it('une nouvelle session annonce que la notice n’est pas acceptée', async () => {
    const r = await h.req('POST', '/api/session', { body: { orqeaToken: 'tok-alice' } });
    expect(r.status).toBe(201);
    expect((r.body as { consent: unknown }).consent).toEqual({ version: NOTICE_VERSION, accepted: false });
  });

  it('403 consent_required sur toutes les routes de jeu et sociales tant que la notice n’est pas acceptée', async () => {
    const cookie = await h.login('tok-bob', { consent: false });
    const date = new Date(T0).toISOString().slice(0, 10);
    const calls: [string, string, unknown?][] = [
      ['GET', `/api/leaderboard?game=entracte&date=${date}`],
      ['GET', '/api/streaks'],
      ['GET', '/api/feed'],
      ['POST', '/api/feed', { text: 'salut' }],
      ['GET', '/api/challenges'],
      ['POST', '/api/challenges', { gameId: 'entracte', date }],
      ['POST', '/api/results', { gameId: 'entracte', date, timeMs: 1, moves: 1, solved: false }],
      ['POST', '/api/puzzles/entracte/start'],
      ['POST', `/api/challenges/${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}/start`],
      ['GET', '/api/agents'],
    ];
    for (const [method, route, body] of calls) {
      const r = await h.req(method, route, { cookie, ...(body === undefined ? {} : { body }) });
      expect(r.status, `${method} ${route}`).toBe(403);
      expect(r.body).toEqual({ error: 'consent_required' });
    }
    expect(h.store.listFeed('b1')).toEqual([]);
  });

  it('session, me, export et consentement restent accessibles avant acceptation', async () => {
    const cookie = await h.login('tok-bob', { consent: false });
    const me = await h.req('GET', '/api/me', { cookie });
    expect(me.status).toBe(200);
    expect((me.body as { consent: unknown }).consent).toEqual({ version: NOTICE_VERSION, accepted: false });
    expect((await h.req('GET', '/api/me/export', { cookie })).status).toBe(200);
    expect((await h.req('DELETE', '/api/session', { cookie })).status).toBe(204);
  });

  it('la suppression du compte reste possible sans acceptation', async () => {
    const cookie = await h.login('tok-carol', { consent: false });
    expect((await h.req('DELETE', '/api/me', { cookie })).status).toBe(204);
    expect((await h.req('GET', '/api/me', { cookie })).status).toBe(401);
  });

  it('après acceptation, les routes répondent et l’acceptation (version, date) est enregistrée', async () => {
    const cookie = await h.login('tok-alice', { consent: false });
    const r = await accept(cookie);
    expect(r.status).toBe(200);
    expect((r.body as { consent: unknown }).consent).toEqual({ version: NOTICE_VERSION, accepted: true });
    expect((await h.req('GET', '/api/feed', { cookie })).status).toBe(200);
    expect((await h.req('POST', '/api/puzzles/entracte/start', { cookie })).status).toBe(200);
    expect(h.store.getConsentVersion('u-alice')).toBe(NOTICE_VERSION);
    const exp = (await h.req('GET', '/api/me/export', { cookie })).body as { consents: { noticeVersion: number; acceptedAt: string }[] };
    expect(exp.consents).toEqual([{ noticeVersion: NOTICE_VERSION, acceptedAt: new Date(T0).toISOString() }]);
  });

  it('l’acceptation survit à une nouvelle session (autre navigateur, reconnexion)', async () => {
    const again = await h.req('POST', '/api/session', { body: { orqeaToken: 'tok-alice' } });
    expect((again.body as { consent: { accepted: boolean } }).consent.accepted).toBe(true);
    const cookie = (again.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    expect((await h.req('GET', '/api/streaks', { cookie })).status).toBe(200);
  });

  it('refuse une version autre que la courante, un corps invalide, et exige X-Interlude', async () => {
    const cookie = await h.login('tok-bob', { consent: false });
    expect((await accept(cookie, NOTICE_VERSION + 1)).status).toBe(409);
    expect((await accept(cookie, 0)).status).toBe(400);
    expect((await h.req('POST', '/api/consent', { cookie, body: { version: NOTICE_VERSION, extra: 1 } })).status).toBe(400);
    expect((await h.req('POST', '/api/consent', { cookie, body: { version: NOTICE_VERSION }, csrf: false })).status).toBe(403);
    expect((await h.req('GET', '/api/consent', { cookie })).status).toBe(405);
    expect((await h.req('POST', '/api/consent', { body: { version: NOTICE_VERSION } })).status).toBe(401);
    expect(h.store.getConsentVersion('u-bob')).toBeNull();
  });

  it('versionnement : une acceptation d’une version antérieure redemande l’acceptation', async () => {
    const cookie = await h.login('tok-bob', { consent: false });
    h.store.acceptConsent('u-bob', NOTICE_VERSION - 1, new Date(T0).toISOString());
    expect((await h.req('GET', '/api/feed', { cookie })).status).toBe(403);
    expect((await accept(cookie)).status).toBe(200);
    expect(h.store.getConsentVersion('u-bob')).toBe(NOTICE_VERSION);
    expect((await h.req('GET', '/api/feed', { cookie })).status).toBe(200);
  });

  it('un joueur qui avait accepté la v1 est de nouveau sollicité (403 consent_required) puis accepte la version courante', async () => {
    expect(NOTICE_VERSION).toBeGreaterThanOrEqual(2);
    const cookie = await h.login('tok-bob', { consent: false });
    h.store.acceptConsent('u-bob', 1, new Date(T0).toISOString());
    for (const route of ['/api/season', '/api/badges', '/api/feed']) {
      const r = await h.req('GET', route, { cookie });
      expect([r.status, (r.body as { error: string }).error], route).toEqual([403, 'consent_required']);
    }
    expect((await h.req('GET', '/api/me', { cookie })).body).toMatchObject({ consent: { version: NOTICE_VERSION, accepted: false } });
    // L'acceptation de l'ancienne version est refusée, la courante passe.
    expect((await accept(cookie, 1)).status).toBe(409);
    expect((await accept(cookie, NOTICE_VERSION)).status).toBe(200);
    expect(h.store.getConsentVersion('u-bob')).toBe(NOTICE_VERSION);
    expect((await h.req('GET', '/api/season', { cookie })).status).toBe(200);
  });

  it('la suppression du compte efface l’acceptation', async () => {
    const cookie = await h.login('tok-bob');
    expect(h.store.getConsentVersion('u-bob')).toBe(NOTICE_VERSION);
    expect((await h.req('DELETE', '/api/me', { cookie })).status).toBe(204);
    expect(h.store.getConsentVersion('u-bob')).toBeNull();
  });
});

describe('purge des comptes inactifs (horloge simulée)', () => {
  it('supprime après INACTIVE_PURGE_DAYS sans activité, conserve les comptes actifs, via le balayage périodique', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const p = await startHarness({ inactivePurgeDays: 365 });
    try {
      const old = await p.login('tok-alice');
      await p.req('POST', '/api/feed', { cookie: old, body: { text: 'vieux message' } });
      p.seedSolved({ id: 'u-alice', displayName: 'Alice' }, 'b1', 'entracte', '2026-12-09');
      // Bob joue 200 jours plus tard : actif. Carol n'a que 364 jours d'inactivité.
      p.clock.t = T0 + 200 * DAY;
      const bob = await p.login('tok-bob');
      await p.req('POST', '/api/feed', { cookie: bob, body: { text: 'message récent' } });
      p.clock.t = T0 + 365 * DAY - 1000;
      vi.advanceTimersByTime(60_000);
      expect(p.store.getConsentVersion('u-alice')).toBe(NOTICE_VERSION); // pas encore 365 jours
      p.clock.t = T0 + 366 * DAY;
      vi.advanceTimersByTime(60_000);
      expect(p.store.getConsentVersion('u-alice')).toBeNull();
      expect(p.store.exportUser('u-alice')).toMatchObject({ results: [], feed: [], sessions: [], consents: [] });
      expect(p.store.getConsentVersion('u-bob')).toBe(NOTICE_VERSION);
      expect(p.store.listFeed('b1').map((f) => f.text)).toEqual(['message récent']);
      expect(p.logs.some((l) => l.includes('purge_inactive_accounts count=1'))).toBe(true);
      expect(p.logs.join('\n')).not.toContain('u-alice');
    } finally {
      vi.useRealTimers();
      await p.close();
    }
  });

  it('une activité récente (résultat, session) empêche la purge ; la purge passe par deleteUser', async () => {
    const p = await startHarness({ inactivePurgeDays: 30 });
    try {
      await p.login('tok-alice');
      const spy = vi.spyOn(p.store, 'deleteUser');
      p.clock.t = T0 + 20 * DAY;
      p.seedSolved({ id: 'u-alice', displayName: 'Alice' }, 'b1', 'entracte', '2026-12-29');
      p.clock.t = T0 + 40 * DAY; // 20 jours après le dernier résultat
      expect(p.store.inactiveUsers(p.clock.t - 30 * DAY, p.clock.t)).toEqual([]);
      p.clock.t = T0 + 51 * DAY; // 31 jours après
      expect(p.store.inactiveUsers(p.clock.t - 30 * DAY, p.clock.t)).toEqual(['u-alice']);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      await p.close();
    }
  });

  it('INACTIVE_PURGE_DAYS=0 désactive la purge', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const p = await startHarness({ inactivePurgeDays: 0 });
    try {
      await p.login('tok-alice');
      p.clock.t = T0 + 5000 * DAY;
      vi.advanceTimersByTime(60_000);
      expect(p.store.getConsentVersion('u-alice')).toBe(NOTICE_VERSION);
    } finally {
      vi.useRealTimers();
      await p.close();
    }
  });

  it('une session encore valide compte comme une activité', async () => {
    const p = await startHarness();
    try {
      await p.login('tok-alice');
      // Cutoff dans le futur de la création, mais la session (12 h) n'a pas expiré.
      expect(p.store.inactiveUsers(T0 + 3_600_000, T0 + 2 * 3_600_000)).toEqual([]);
      expect(p.store.inactiveUsers(T0 + 3_600_000, T0 + 13 * 3_600_000)).toEqual(['u-alice']);
    } finally {
      await p.close();
    }
  });
});
