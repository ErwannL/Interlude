import { describe, expect, it } from 'vitest';
import { SOUND_KEY, isSoundEnabled, playSound, setSoundEnabled } from './sound';
import { createMemoryStore } from './storage';

describe('sound', () => {
  it('est désactivé par défaut', () => {
    expect(isSoundEnabled(createMemoryStore())).toBe(false);
  });
  it('persiste le choix sous interlude:v1:sound', () => {
    const store = createMemoryStore();
    setSoundEnabled(true, store);
    expect(store.getItem(SOUND_KEY)).toBe('on');
    expect(isSoundEnabled(store)).toBe(true);
    setSoundEnabled(false, store);
    expect(isSoundEnabled(store)).toBe(false);
  });
  it('ne plante pas sans AudioContext, activé ou non', () => {
    const store = createMemoryStore();
    expect(() => playSound('success', store)).not.toThrow();
    setSoundEnabled(true, store);
    expect(() => playSound('failure', store)).not.toThrow();
  });
  it('ne plante pas si le stockage lève', () => {
    const broken = {
      getItem: (): string | null => {
        throw new Error('x');
      },
      setItem: (): void => {
        throw new Error('x');
      },
    };
    expect(isSoundEnabled(broken)).toBe(false);
    expect(() => setSoundEnabled(true, broken)).not.toThrow();
  });
});
