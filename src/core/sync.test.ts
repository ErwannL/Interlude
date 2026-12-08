// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createMemoryStore, getStreak, loadProgress, recordSolvedDay, saveProgress } from './storage';
import { watchStorage } from './sync';

const fire = (key: string | null): void => {
  window.dispatchEvent(new StorageEvent('storage', { key }));
};

describe('watchStorage', () => {
  it('notifie pour les clés interlude:v1:* et le vidage, pas pour les autres', () => {
    const seen: (string | null)[] = [];
    const stop = watchStorage((c) => seen.push(c.key));
    fire('interlude:v1:progress:sprint:2026-12-08');
    fire('autre:cle');
    fire(null);
    stop();
    fire('interlude:v1:streak');
    expect(seen).toEqual(['interlude:v1:progress:sprint:2026-12-08', null]);
  });
  it('reflète en lecture une résolution faite dans un autre onglet (stockage partagé)', () => {
    const shared = createMemoryStore();
    let refreshed = 0;
    const stop = watchStorage(() => {
      refreshed++;
      expect(loadProgress('sprint', '2026-12-08', shared)?.solved).toBe(true);
      expect(getStreak('2026-12-08', shared)).toBe(1);
    });
    // Onglet B résout ; onglet A (encore en cours) sauvegarde ensuite un état non terminal.
    saveProgress('sprint', '2026-12-08', { solved: true, timeMs: 1000, moves: 3 }, shared);
    recordSolvedDay('2026-12-08', shared);
    fire('interlude:v1:progress:sprint:2026-12-08');
    saveProgress('sprint', '2026-12-08', { solved: false, timeMs: 50, moves: 1 }, shared);
    stop();
    expect(refreshed).toBe(1);
    expect(loadProgress('sprint', '2026-12-08', shared)).toEqual({ solved: true, timeMs: 1000, moves: 3 });
  });
});
