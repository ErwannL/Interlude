import { describe, expect, it, vi } from 'vitest';
import { parseMode, parsePollMs } from './mode';
import { splitHash, takeTokenFromUrl } from './token';

describe('splitHash', () => {
  it('extrait le jeton et conserve le reste du fragment', () => {
    expect(splitHash('#orqea_token=abc.DEF-1_2~3+/=')).toEqual({ token: 'abc.DEF-1_2~3+/=', rest: '', found: true });
    expect(splitHash('#/equipe&orqea_token=abc')).toEqual({ token: 'abc', rest: '/equipe', found: true });
    expect(splitHash('#/equipe')).toEqual({ token: null, rest: '/equipe', found: false });
  });
  it('rejette un jeton hors charset mais signale sa présence', () => {
    expect(splitHash('#orqea_token=<script>')).toMatchObject({ token: null, found: true });
    expect(splitHash('#orqea_token=%E0%A4%A')).toMatchObject({ token: null, found: true });
    expect(splitHash(`#orqea_token=${'a'.repeat(8193)}`)).toMatchObject({ token: null, found: true });
  });
});

describe('takeTokenFromUrl', () => {
  it('efface le jeton via replaceState et garde chemin, requête et route', () => {
    const replaceState = vi.fn();
    const token = takeTokenFromUrl(
      { pathname: '/app/', search: '?x=1', hash: '#/equipe&orqea_token=tok' },
      { state: null, replaceState },
    );
    expect(token).toBe('tok');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/app/?x=1#/equipe');
  });
  it('ne touche pas à l’URL sans jeton', () => {
    const replaceState = vi.fn();
    expect(takeTokenFromUrl({ pathname: '/', search: '', hash: '#/cgu' }, { state: null, replaceState })).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });
});

describe('mode', () => {
  it('token par défaut, iframe sur demande', () => {
    expect(parseMode(undefined)).toBe('token');
    expect(parseMode('autre')).toBe('token');
    expect(parseMode('iframe')).toBe('iframe');
  });
  it('intervalle borné', () => {
    expect(parsePollMs(undefined)).toBe(10_000);
    expect(parsePollMs('1000')).toBe(1000);
    expect(parsePollMs('10')).toBe(10_000);
  });
});
