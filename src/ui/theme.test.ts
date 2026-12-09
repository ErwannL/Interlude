// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryStore } from '../core/storage';
import { THEME_KEY, applyTheme, effectiveTheme, loadTheme, saveTheme } from './theme';

describe('thème', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
  });
  it('sombre par défaut, clair si le système le demande, le choix du joueur prime', () => {
    const store = createMemoryStore();
    expect(loadTheme(store)).toBeNull();
    expect(effectiveTheme(store)).toBe('dark');
    expect(effectiveTheme(store, true)).toBe('light');
    saveTheme('dark', store);
    expect(effectiveTheme(store, true)).toBe('dark');
    saveTheme('light', store);
    expect(effectiveTheme(store)).toBe('light');
  });
  it('ignore une valeur inconnue', () => {
    const store = createMemoryStore();
    store.setItem(THEME_KEY, 'rose');
    expect(loadTheme(store)).toBeNull();
  });
  it('applique ou retire data-theme', () => {
    const store = createMemoryStore();
    applyTheme(store);
    expect(document.documentElement.dataset.theme).toBeUndefined();
    saveTheme('light', store);
    applyTheme(store);
    expect(document.documentElement.dataset.theme).toBe('light');
    applyTheme(createMemoryStore());
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
  it('survit à un stockage qui échoue', () => {
    const broken = {
      getItem: (): string | null => {
        throw new Error('x');
      },
      setItem: (): void => {
        throw new Error('x');
      },
    };
    expect(loadTheme(broken)).toBeNull();
    expect(() => saveTheme('light', broken)).not.toThrow();
  });
});
