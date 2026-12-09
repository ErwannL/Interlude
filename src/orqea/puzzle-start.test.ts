import { beforeEach, describe, expect, it, vi } from 'vitest';

const startPuzzle = vi.fn();
vi.mock('./api', () => ({ api: { startPuzzle: (g: string) => startPuzzle(g) as Promise<unknown> } }));

import { ApiClient } from './client';
import { setConnection } from './connection';
import { awaitPuzzleStart, beginPuzzle } from './puzzle-start';
import { HttpTeamBackend } from '../social/http';

const server = { kind: 'server', user: { id: 'u', displayName: 'U' }, team: { id: 't', name: 'T' }, consent: { version: 1, accepted: true } } as const;

beforeEach(() => {
  startPuzzle.mockReset();
  setConnection(null);
});

describe('beginPuzzle', () => {
  it('ne fait rien sans session serveur', async () => {
    beginPuzzle('pausa');
    await awaitPuzzleStart('pausa');
    expect(startPuzzle).not.toHaveBeenCalled();
  });

  it('déclare le départ une seule fois par jeu, puis laisse réessayer après un échec', async () => {
    setConnection(server);
    startPuzzle.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue({ startedAt: 'x', date: 'y' });
    beginPuzzle('respire-test');
    beginPuzzle('respire-test');
    expect(startPuzzle).toHaveBeenCalledTimes(1);
    await awaitPuzzleStart('respire-test'); // l'échec est avalé
    beginPuzzle('respire-test');
    expect(startPuzzle).toHaveBeenCalledTimes(2);
    await awaitPuzzleStart('respire-test');
    beginPuzzle('respire-test');
    expect(startPuzzle).toHaveBeenCalledTimes(2);
  });
});

describe('HttpTeamBackend.submitResult', () => {
  const submission = { gameId: 'focus-test', date: '2026-12-09', timeMs: 12_345.6, moves: 9, player: { id: 'u', displayName: 'U' } };
  const ok = (): Response => new Response(JSON.stringify({ accepted: true }), { status: 201 });

  it('attend le départ, envoie la solution d\'une victoire et jamais le joueur', async () => {
    setConnection(server);
    const order: string[] = [];
    startPuzzle.mockImplementation(async () => {
      await Promise.resolve();
      order.push('start');
      return { startedAt: 'x', date: 'y' };
    });
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => {
      order.push('results');
      return ok();
    });
    const backend = new HttpTeamBackend(new ApiClient({ fetch: fetchMock as unknown as typeof fetch }));
    beginPuzzle('focus-test');
    await backend.submitResult({ ...submission, solved: true, solution: { matched: [0, 1], moves: 8 } });
    expect(order).toEqual(['start', 'results']);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(init.body as string)).toEqual({
      gameId: 'focus-test',
      date: '2026-12-09',
      timeMs: 12_346,
      moves: 9,
      solved: true,
      mode: 'normal',
      solution: { matched: [0, 1], moves: 8 },
    });
  });

  it('n\'envoie pas de solution pour une partie ratée', async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => ok());
    const backend = new HttpTeamBackend(new ApiClient({ fetch: fetchMock as unknown as typeof fetch }));
    await backend.submitResult({ ...submission, solved: false, solution: { x: 1 } });
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(init.body as string)).not.toHaveProperty('solution');
  });
});
