/** La tâche périodique de nettoyage ne doit jamais arrêter le processus : une erreur est journalisée, le tour suivant réessaie. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startHarness } from './harness.js';

afterEach(() => vi.useRealTimers());

describe('balayage périodique', () => {
  it('journalise l’erreur sans exception non interceptée, puis continue au tour suivant', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const h = await startHarness();
    try {
      let calls = 0;
      const real = h.store.purgeExpiredSessions.bind(h.store);
      h.store.purgeExpiredSessions = (t: number) => {
        calls += 1;
        if (calls === 1) throw new Error('database is locked');
        return real(t);
      };
      expect(() => vi.advanceTimersByTime(60_000)).not.toThrow();
      expect(calls).toBe(1);
      expect(h.logs.some((l) => l.includes('error sweeper Error'))).toBe(true);
      // Le message ne contient pas le détail de l'erreur (pas de fuite de chemin ou de requête).
      expect(h.logs.join('\n')).not.toContain('database is locked');
      expect(() => vi.advanceTimersByTime(60_000)).not.toThrow();
      expect(calls).toBe(2);
    } finally {
      vi.useRealTimers();
      await h.close();
    }
  });
});
