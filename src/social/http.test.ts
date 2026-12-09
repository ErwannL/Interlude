import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../orqea/client';
import { HttpTeamBackend } from './http';

const ID = '11111111-1111-1111-1111-111111111111';

function fakeApi(): { api: ApiClient; calls: string[]; bodies: unknown[]; releaseStart: () => void } {
  const calls: string[] = [];
  const bodies: unknown[] = [];
  let release = (): void => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const api = {
    startChallenge: vi.fn(async () => {
      calls.push('start');
      await gate;
      return { startedAt: 'x', date: '2026-12-09' };
    }),
    request: vi.fn((_m: string, path: string, _s: unknown, opts?: { body?: unknown }) => {
      calls.push(path);
      bodies.push(opts?.body);
      return Promise.resolve({ id: ID, status: 'won' });
    }),
  } as unknown as ApiClient;
  return { api, calls, bodies, releaseStart: release };
}

describe('HttpTeamBackend : défis vérifiés par le serveur', () => {
  it('la réponse attend le départ du défi et joint la solution', async () => {
    const { api, calls, bodies, releaseStart } = fakeApi();
    const backend = new HttpTeamBackend(api);
    void backend.startChallenge(ID);
    const done = backend.respondChallenge(ID, { solved: true, timeMs: 1234.6, moves: 3, solution: { guess: 4 } });
    await Promise.resolve();
    expect(calls).toEqual(['start']);
    releaseStart();
    await done;
    expect(calls).toEqual(['start', `/api/challenges/${ID}/respond`]);
    expect(bodies[0]).toEqual({ timeMs: 1235, moves: 3, solved: true, solution: { guess: 4 } });
  });

  it('n\'envoie pas de solution pour une partie ratée, et un départ en échec ne bloque pas la réponse', async () => {
    const { api, bodies } = fakeApi();
    (api as unknown as { startChallenge: () => Promise<never> }).startChallenge = () => Promise.reject(new Error('réseau'));
    const backend = new HttpTeamBackend(api);
    await backend.startChallenge(ID);
    await backend.respondChallenge(ID, { solved: false, timeMs: 10, moves: 1, solution: { guess: 4 } });
    expect(bodies[0]).toEqual({ timeMs: 10, moves: 1, solved: false });
  });
});

describe('HttpTeamBackend : saison et badges', () => {
  it('lit /api/season et /api/badges (scope) en ne gardant que les champs du contrat', async () => {
    const paths: string[] = [];
    const payloads: Record<string, unknown> = {
      '/api/season': { season: { id: '2026-12' }, scoring: { first: 10 }, standings: [], me: null },
      '/api/badges?scope=me': { definitions: [], me: { badges: [] }, team: [], extra: 1 },
      '/api/badges?scope=team': { definitions: [], me: { badges: [] }, team: [{ badges: [] }] },
    };
    const api = {
      request: vi.fn((_m: string, path: string) => {
        paths.push(path);
        return Promise.resolve(payloads[path]);
      }),
    } as unknown as ApiClient;
    const backend = new HttpTeamBackend(api);
    expect(Object.keys(await backend.getSeason()).sort()).toEqual(['scoring', 'season', 'standings']);
    expect(Object.keys(await backend.getBadges()).sort()).toEqual(['me', 'team']);
    expect((await backend.getBadges('team')).team).toHaveLength(1);
    expect(paths).toEqual(['/api/season', '/api/badges?scope=me', '/api/badges?scope=team']);
  });
});

describe('schémas de saison et de badges', () => {
  it('acceptent la réponse du serveur et refusent un badge inconnu', async () => {
    const { seasonSchema, badgesSchema } = await import('../orqea/client');
    const player = { id: 'u', displayName: 'U' };
    expect(
      seasonSchema.safeParse({
        season: { id: '2026-12', start: '2026-12-01', end: '2026-12-31', daysLeft: 22, current: true },
        scoring: { first: 10, second: 7, third: 5, other: 2 },
        standings: [{ rank: 1, player, points: 10, wins: 1, solved: 1 }],
        me: { rank: 1, player, points: 10, wins: 1, solved: 1 },
      }).success,
    ).toBe(true);
    const member = { player, badges: [{ id: 'streak-7', earnedOn: '2026-12-07' }] };
    expect(badgesSchema.safeParse({ definitions: ['streak-7'], me: member, team: [] }).success).toBe(true);
    expect(badgesSchema.safeParse({ definitions: [], me: { player, badges: [{ id: 'nope', earnedOn: '2026-12-07' }] }, team: [] }).success).toBe(false);
  });
});
