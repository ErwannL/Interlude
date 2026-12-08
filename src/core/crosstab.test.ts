// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { watchGameFinished } from './crosstab';
import { createMemoryStore, saveProgress } from './storage';

const fire = (): void => {
  window.dispatchEvent(new StorageEvent('storage', { key: 'interlude:v1:progress:sprint:2026-12-08' }));
};

describe('watchGameFinished', () => {
  it('ignore une progression en cours, puis signale une résolution une seule fois', () => {
    const store = createMemoryStore();
    const seen: unknown[] = [];
    const stop = watchGameFinished('sprint', '2026-12-08', store, (o) => seen.push(o));
    saveProgress('sprint', '2026-12-08', { solved: false, timeMs: 10, moves: 1 }, store);
    fire();
    expect(seen).toHaveLength(0);
    saveProgress('sprint', '2026-12-08', { solved: true, timeMs: 5000, moves: 4 }, store);
    fire();
    fire();
    expect(seen).toEqual([{ solved: true, timeMs: 5000, moves: 4 }]);
    stop();
  });
  it('signale un échec, ignore les autres jeux et respecte l’arrêt', () => {
    const store = createMemoryStore();
    const seen: { failed?: boolean }[] = [];
    const stop = watchGameFinished('sidequest', '2026-12-08', store, (o) => seen.push(o));
    saveProgress('sprint', '2026-12-08', { solved: true, timeMs: 1, moves: 1 }, store);
    fire();
    expect(seen).toHaveLength(0);
    saveProgress('sidequest', '2026-12-08', { solved: false, failed: true, timeMs: 9000, moves: 6 }, store);
    fire();
    expect(seen[0]?.failed).toBe(true);
    stop();

    const stopped: unknown[] = [];
    const stop2 = watchGameFinished('sidequest', '2026-12-08', store, (o) => stopped.push(o));
    stop2();
    fire();
    expect(stopped).toHaveLength(0);
  });
});
