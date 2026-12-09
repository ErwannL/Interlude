import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAllowedOrigin, parseAllowedOrigins, startBridge } from './bridge';
import { clearSession, getSession } from './session';

const ORIGIN = 'https://app.orqea.example';
const auth = (expiresAt = Date.now() + 60_000) => ({
  v: 1,
  type: 'orqea:auth',
  token: 't',
  expiresAt,
  user: { id: 'u', displayName: 'Alice' },
  team: { id: 't', name: 'Équipe' },
});
const progress = { v: 1, type: 'orqea:agent-progress', tasks: [{ id: 'a', title: 'T', progress: 0.2 }] };
const done = { v: 1, type: 'orqea:task-done', taskId: 'a', title: 'T' };

function setup(allowed: string[] = [ORIGIN], withParent = true) {
  let handler: ((e: Event) => void) | undefined;
  const parent = { postMessage: vi.fn() };
  const target = {
    addEventListener: (_: string, h: (e: Event) => void) => {
      handler = h;
    },
    removeEventListener: vi.fn(),
  };
  const events = { onProgress: vi.fn(), onTaskDone: vi.fn() };
  const stop = startBridge({
    allowedOrigins: allowed,
    parent: withParent ? parent : null,
    target: target as unknown as Window,
    events,
  });
  const deliver = (data: unknown, origin = ORIGIN, source: unknown = parent): void =>
    handler?.({ data, origin, source } as unknown as MessageEvent);
  return { parent, events, deliver, stop, target, hasHandler: () => handler !== undefined };
}

afterEach(() => clearSession());

describe('origines autorisées', () => {
  it('parse la liste, ignore joker et valeurs invalides, normalise', () => {
    expect(parseAllowedOrigins(' https://a.example/chemin , *, nimportequoi, http://localhost:4174 ,https://a.example')).toEqual([
      'https://a.example',
      'http://localhost:4174',
    ]);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins('')).toEqual([]);
  });

  it('compare strictement', () => {
    expect(isAllowedOrigin(ORIGIN, [ORIGIN])).toBe(true);
    expect(isAllowedOrigin(ORIGIN + '.evil.com', [ORIGIN])).toBe(false);
    expect(isAllowedOrigin('null', [ORIGIN])).toBe(false);
  });
});

describe('pont postMessage', () => {
  it('annonce ready avec un targetOrigin explicite, jamais "*"', () => {
    const { parent } = setup(['https://a.example', 'https://b.example']);
    expect(parent.postMessage).toHaveBeenCalledTimes(2);
    for (const call of parent.postMessage.mock.calls) {
      expect(call[0]).toEqual({ v: 1, type: 'interlude:ready' });
      expect(call[1]).not.toBe('*');
    }
    expect(parent.postMessage.mock.calls.map((c) => c[1])).toEqual(['https://a.example', 'https://b.example']);
  });

  it('accepte auth puis progression et fin de tâche de l’origine autorisée', () => {
    const { deliver, events } = setup();
    deliver(auth());
    expect(getSession()?.user.displayName).toBe('Alice');
    deliver(progress);
    deliver(done);
    expect(events.onProgress).toHaveBeenCalledOnce();
    expect(events.onTaskDone).toHaveBeenCalledOnce();
  });

  it('ignore une origine non autorisée', () => {
    const { deliver, events } = setup();
    deliver(auth(), 'https://evil.example');
    expect(getSession()).toBeNull();
    deliver(auth());
    deliver(progress, 'https://evil.example');
    deliver(done, 'https://evil.example');
    expect(events.onProgress).not.toHaveBeenCalled();
    expect(events.onTaskDone).not.toHaveBeenCalled();
  });

  it('ignore une source qui n’est pas le parent', () => {
    const { deliver } = setup();
    deliver(auth(), ORIGIN, {});
    expect(getSession()).toBeNull();
  });

  it('ignore les messages invalides', () => {
    const { deliver } = setup();
    deliver({ ...auth(), v: 2 });
    deliver({ type: 'orqea:auth' });
    deliver('x');
    expect(getSession()).toBeNull();
  });

  it('ignore un jeton déjà expiré', () => {
    const { deliver } = setup();
    deliver(auth(Date.now() - 1));
    expect(getSession()).toBeNull();
  });

  it('sans session : progression et fin de tâche sans session sont ignorées', () => {
    const { deliver, events } = setup();
    deliver(progress);
    deliver(done);
    expect(events.onProgress).not.toHaveBeenCalled();
    expect(events.onTaskDone).not.toHaveBeenCalled();
  });

  it('hors iframe ou sans origine configurée : rien n’est écouté ni envoyé', () => {
    const a = setup([ORIGIN], false);
    expect(a.hasHandler()).toBe(false);
    const b = setup([]);
    expect(b.hasHandler()).toBe(false);
    expect(b.parent.postMessage).not.toHaveBeenCalled();
  });

  it('stop retire l’écouteur', () => {
    const { stop, target } = setup();
    stop();
    expect(target.removeEventListener).toHaveBeenCalled();
  });
});
