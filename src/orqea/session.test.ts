import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, getSession, isAuthenticated, onSessionChange, setSession } from './session';
import type { AuthMessage } from './protocol';

const msg = (expiresAt: number): AuthMessage => ({
  v: 1,
  type: 'orqea:auth',
  token: 'secret',
  expiresAt,
  user: { id: 'u', displayName: 'Alice' },
  team: { id: 't', name: 'Équipe' },
});

describe('session Orqea (mémoire)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => {
    clearSession();
    vi.useRealTimers();
  });

  it('aucune session par défaut', () => {
    expect(getSession()).toBeNull();
    expect(isAuthenticated()).toBe(false);
  });

  it('refuse un jeton déjà expiré', () => {
    expect(setSession(msg(999_999))).toBe(false);
    expect(isAuthenticated()).toBe(false);
  });

  it('expire à expiresAt et notifie', () => {
    const seen: (string | null)[] = [];
    const off = onSessionChange((s) => seen.push(s?.user.displayName ?? null));
    expect(setSession(msg(1_005_000))).toBe(true);
    expect(getSession()?.token).toBe('secret');
    vi.advanceTimersByTime(4_999);
    expect(isAuthenticated()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(isAuthenticated()).toBe(false);
    expect(seen).toEqual(['Alice', null]);
    off();
  });

  it('getSession refuse un jeton expiré même sans timer', () => {
    setSession(msg(1_005_000));
    expect(getSession(1_005_001)).toBeNull();
  });

  it('ne persiste rien dans le stockage', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => store.set(k, v) });
    setSession(msg(1_005_000));
    expect(store.size).toBe(0);
    vi.unstubAllGlobals();
  });
});
