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
