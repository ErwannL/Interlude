import { describe, expect, it } from 'vitest';
import type { ChallengeInput } from './backend';
import { challengeLink, codeFromHash, decodeChallenge, encodeChallenge, MAX_CODE_LENGTH } from './challenge';

const sample: ChallengeInput = {
  gameId: 'focus',
  date: '2026-12-08',
  from: { id: 'abc-123', displayName: 'Léa 🌟' },
  target: { timeMs: 61_000, moves: 17 },
  toName: 'Sam',
};

const enc = (obj: unknown): string => Buffer.from(JSON.stringify(obj)).toString('base64url');
const base = { v: 1, g: 'focus', d: '2026-12-08', t: 1000, m: 5, f: { id: 'p1', n: 'Léa' } };

describe('défi : encodage', () => {
  it('aller-retour exact (accents et emoji compris)', () => {
    expect(decodeChallenge(encodeChallenge(sample))).toEqual(sample);
  });

  it('produit du base64url sans padding', () => {
    expect(encodeChallenge(sample)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('lien et extraction du hash', () => {
    const link = challengeLink(sample, 'https://x.test/app/');
    expect(link.startsWith('https://x.test/app/#/defi/')).toBe(true);
    expect(codeFromHash(link.slice(link.indexOf('#')))).toBe(encodeChallenge(sample));
    expect(codeFromHash('#/equipe')).toBeNull();
  });
});

describe('défi : entrées malveillantes', () => {
  it('accepte le cas nominal de référence', () => {
    expect(decodeChallenge(enc(base))).not.toBeNull();
  });

  it.each([
    ['vide', ''],
    ['caractères hors alphabet', 'abc$%^'],
    ['base64 standard avec + /', 'a+b/cd=='],
    ['longueur impossible', 'A'],
    ['pas du JSON', Buffer.from('hello').toString('base64url')],
    ['trop long', 'A'.repeat(MAX_CODE_LENGTH + 1)],
    ['UTF-8 invalide', Buffer.from([0xff, 0xfe, 0xfd]).toString('base64url')],
  ])('rejette : %s', (_n, code) => {
    expect(decodeChallenge(code)).toBeNull();
  });

  it('rejette les types non chaîne', () => {
    for (const v of [null, undefined, 42, {}, []]) expect(decodeChallenge(v)).toBeNull();
  });

  it.each([
    ['tableau', [1, 2]],
    ['null', null],
    ['version inconnue', { ...base, v: 2 }],
    ['clé en trop', { ...base, extra: 1 }],
    ['jeu invalide (majuscules)', { ...base, g: 'FOCUS' }],
    ['jeu avec injection', { ...base, g: 'a<script>' }],
    ['date inexistante', { ...base, d: '2026-02-31' }],
    ['date mal formée', { ...base, d: '8/12/2026' }],
    ['temps négatif', { ...base, t: -1 }],
    ['temps non entier', { ...base, t: 1.5 }],
    ['temps énorme', { ...base, t: 1e12 }],
    ['temps en chaîne', { ...base, t: '12' }],
    ['coups énormes', { ...base, m: 10 ** 9 }],
    ['joueur absent', { ...base, f: undefined }],
    ['joueur avec clé en trop', { ...base, f: { id: 'a', n: 'b', admin: true } }],
    ['identifiant avec caractère de contrôle (NUL)', { ...base, f: { id: 'a\u0000b', n: 'b' } }],
    ['identifiant avec retour ligne', { ...base, f: { id: 'a\nb', n: 'b' } }],
    ['identifiant avec caractère de format (RTL)', { ...base, f: { id: 'a\u202eb', n: 'b' } }],
    ['identifiant vide', { ...base, f: { id: '', n: 'b' } }],
    ['identifiant trop long (129)', { ...base, f: { id: 'x'.repeat(129), n: 'b' } }],
    ['identifiant non chaîne', { ...base, f: { id: 42, n: 'b' } }],
    ['pseudonyme vide', { ...base, f: { id: 'a', n: '   ' } }],
    ['pseudonyme non chaîne', { ...base, f: { id: 'a', n: { x: 1 } } }],
    ['destinataire non chaîne', { ...base, to: 5 }],
  ])('rejette : %s', (_n, obj) => {
    expect(decodeChallenge(enc(obj))).toBeNull();
  });

  it('rejette une clé __proto__ injectée', () => {
    const raw =
      '{"v":1,"g":"focus","d":"2026-12-08","t":1,"m":1,"f":{"id":"a","n":"b"},"__proto__":{"x":1}}';
    expect(decodeChallenge(Buffer.from(raw).toString('base64url'))).toBeNull();
  });

  it('borne et nettoie les pseudonymes (contrôles, longueur)', () => {
    const out = decodeChallenge(enc({ ...base, f: { id: 'a', n: `  A\u0000B\n${'x'.repeat(100)}` } }));
    expect(out?.from.displayName.length).toBeLessThanOrEqual(24);
    expect(/[\n]/.test(out?.from.displayName ?? '') || (out?.from.displayName ?? '').includes(String.fromCharCode(0))).toBe(false);
    expect(out?.from.displayName.startsWith('A B')).toBe(true);
  });

  it('le HTML reste une simple chaîne bornée', () => {
    const out = decodeChallenge(enc({ ...base, f: { id: 'a', n: '<img src=x onerror=alert(1)>' } }));
    expect(out?.from.displayName).toBe('<img src=x onerror=alert(1)>'.slice(0, 24));
  });

  describe('identifiants Orqea variés', () => {
    const uuid = '3f2b8c1e-9a4d-4e7b-8c55-0d1e2f3a4b5c';
    it.each([
      ['e-mail', 'léa.martin+jeux@exemple.fr'],
      ['UUID', uuid],
      ['unicode', '玩家-Zoé-🌟'],
      ['avec espaces et symboles', 'org/user 42:#x'],
      ['128 caractères', 'a'.repeat(128)],
      ['128 points de code astraux', '🌟'.repeat(64)],
    ])('aller-retour : %s', (_n, id) => {
      const c = { gameId: 'focus', date: '2026-12-08', from: { id, displayName: 'Léa' }, target: { timeMs: 1000, moves: 5 } };
      const code = encodeChallenge(c);
      expect(code.length).toBeLessThanOrEqual(MAX_CODE_LENGTH);
      expect(decodeChallenge(code)?.from.id).toBe(id);
    });

    it('conserve le HTML tel quel (rendu en textContent uniquement)', () => {
      const id = '<b>x</b>@a.fr';
      expect(decodeChallenge(enc({ ...base, f: { id, n: 'b' } }))?.from.id).toBe(id);
    });
  });
});
