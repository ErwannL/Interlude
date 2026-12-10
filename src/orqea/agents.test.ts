import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAgentsPoller, type Visibility } from './agents';
import { ApiClient, ApiError, type AgentsSnapshot } from './client';
import { HttpTeamBackend } from '../social/http';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function visibility(): Visibility & { set(h: boolean): void } {
  let hidden = false;
  const subs = new Set<() => void>();
  return {
    hidden: () => hidden,
    subscribe: (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    set(h) {
      hidden = h;
      for (const s of subs) s();
    },
  };
}

describe('startAgentsPoller', () => {
  it('toast une seule fois par tâche terminée, sans rejouer l’historique du premier relevé', async () => {
    const snaps: AgentsSnapshot[] = [
      { tasks: [], done: [{ taskId: 'old', title: 'Ancienne', at: 'x' }] },
      { tasks: [], done: [{ taskId: 'old', title: 'Ancienne', at: 'x' }, { taskId: 'n', title: 'Nouvelle', at: 'x' }] },
      { tasks: [], done: [{ taskId: 'n', title: 'Nouvelle', at: 'x' }] },
    ];
    let i = 0;
    const onDone = vi.fn();
    const p = startAgentsPoller({
      fetchAgents: () => Promise.resolve(snaps[Math.min(i++, snaps.length - 1)] as AgentsSnapshot),
      onTasks: vi.fn(),
      onDone,
      intervalMs: 1000,
      visibility: visibility(),
    });
    await vi.advanceTimersByTimeAsync(3500);
    p.stop();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ taskId: 'n', title: 'Nouvelle' });
  });

  it('se met en pause quand l’onglet est caché et reprend à son retour', async () => {
    const vis = visibility();
    const fetchAgents = vi.fn(() => Promise.resolve({ tasks: [], done: [] }));
    const p = startAgentsPoller({ fetchAgents, onTasks: vi.fn(), onDone: vi.fn(), intervalMs: 1000, visibility: vis });
    await vi.advanceTimersByTimeAsync(10);
    vis.set(true);
    const n = fetchAgents.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchAgents.mock.calls.length).toBe(n);
    vis.set(false);
    await vi.advanceTimersByTimeAsync(10);
    expect(fetchAgents.mock.calls.length).toBe(n + 1);
    p.stop();
  });

  it('continue d’interroger onglet caché si keepPollingHidden (notifications système)', async () => {
    const vis = visibility();
    const fetchAgents = vi.fn(() => Promise.resolve({ tasks: [], done: [] }));
    const p = startAgentsPoller({ fetchAgents, onTasks: vi.fn(), onDone: vi.fn(), intervalMs: 1000, visibility: vis, keepPollingHidden: () => true });
    await vi.advanceTimersByTimeAsync(10);
    vis.set(true);
    const n = fetchAgents.mock.calls.length;
    await vi.advanceTimersByTimeAsync(3000);
    expect(fetchAgents.mock.calls.length).toBeGreaterThan(n);
    p.stop();
  });

  it('s’arrête définitivement sur 401', async () => {
    const fetchAgents = vi.fn(() => Promise.reject(new ApiError(401, 'session_expired')));
    startAgentsPoller({ fetchAgents, onTasks: vi.fn(), onDone: vi.fn(), intervalMs: 1000, visibility: visibility() });
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchAgents).toHaveBeenCalledTimes(1);
  });
});

describe('ApiClient / HttpTeamBackend', () => {
  const json = (status: number, body: unknown): Response =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  it('envoie X-Interlude et le cookie même origine sur les appels mutants', async () => {
    const f = vi.fn(async (...args: [string, RequestInit]) => json(201, { accepted: args.length > 0 }));
    const backend = new HttpTeamBackend(new ApiClient({ fetch: f as unknown as typeof fetch }));
    await backend.submitResult({
      gameId: 'entracte', date: '2026-12-08', timeMs: 1234.4, moves: 3, solved: true, player: { id: 'x', displayName: 'X' },
    });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/results');
    expect(init.credentials).toBe('same-origin');
    expect((init.headers as Record<string, string>)['X-Interlude']).toBe('1');
    expect(JSON.parse(init.body as string)).toEqual({ gameId: 'entracte', date: '2026-12-08', timeMs: 1234, moves: 3, solved: true, mode: 'normal' });
  });

  it('refuse une réponse hors schéma et signale le 401', async () => {
    const onUnauthorized = vi.fn();
    const bad = new HttpTeamBackend(new ApiClient({ fetch: (() => Promise.resolve(json(200, [{ nope: 1 }]))) as typeof fetch }));
    await expect(bad.getLeaderboard('entracte', '2026-12-08')).rejects.toMatchObject({ code: 'invalid_response' });
    const unauth = new ApiClient({ fetch: (() => Promise.resolve(json(401, { error: 'unauthenticated' }))) as typeof fetch, onUnauthorized });
    await expect(new HttpTeamBackend(unauth).getStreaks()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
    // createSession : un 401 n'est pas « session perdue ».
    await expect(unauth.createSession('t')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('échec réseau : erreur de statut 0', async () => {
    const c = new ApiClient({ fetch: (() => Promise.reject(new TypeError('x'))) as typeof fetch });
    await expect(c.me()).rejects.toMatchObject({ status: 0 });
  });
});
