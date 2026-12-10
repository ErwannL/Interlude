import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseFrameAncestors, loadConfig } from '../src/config.js';
import { deriveKey, hashSessionId, newSessionId, seal, unseal } from '../src/crypto.js';
import { RateLimiter, SqliteRateLimiter } from '../src/ratelimit.js';
import { Store } from '../src/db.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { compareResults, computeStreaks, judge } from '../src/ranking.js';
import { resolveSafe } from '../src/static.js';

describe('crypto', () => {
  const key = deriveKey('x'.repeat(40));
  it('scelle et descelle, sans laisser le clair dans le scellé', () => {
    const sealed = seal(key, 'tok-secret-123', 'ctx');
    expect(sealed).not.toContain('tok-secret-123');
    expect(Buffer.from(sealed, 'base64').toString('utf8')).not.toContain('tok-secret-123');
    expect(unseal(key, sealed, 'ctx')).toBe('tok-secret-123');
  });
  it('refuse un autre contexte, une autre clé et une altération', () => {
    const sealed = seal(key, 'abc', 'ctx');
    expect(unseal(key, sealed, 'autre')).toBeNull();
    expect(unseal(deriveKey('y'.repeat(40)), sealed, 'ctx')).toBeNull();
    const buf = Buffer.from(sealed, 'base64');
    buf[buf.length - 1] = (buf[buf.length - 1] ?? 0) ^ 1;
    expect(unseal(key, buf.toString('base64'), 'ctx')).toBeNull();
    expect(unseal(key, 'zz', 'ctx')).toBeNull();
  });
  it('génère des identifiants de session de 32 octets, uniques, et les hache', () => {
    const a = newSessionId();
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(newSessionId()).not.toBe(a);
    expect(hashSessionId(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionId(a)).not.toContain(a);
  });
});

describe('ranking', () => {
  it('classe résolu > temps > coups', () => {
    const r = (solved: boolean, timeMs: number, moves: number) => ({ solved, timeMs, moves });
    expect(compareResults(r(true, 9000, 9), r(false, 1, 1))).toBeLessThan(0);
    expect(compareResults(r(true, 100, 9), r(true, 200, 1))).toBeLessThan(0);
    expect(compareResults(r(true, 100, 3), r(true, 100, 4))).toBeLessThan(0);
    expect(compareResults(r(true, 100, 3), r(true, 100, 3))).toBe(0);
  });
  it('juge un défi', () => {
    const target = { timeMs: 1000, moves: 10 };
    expect(judge({ solved: true, timeMs: 900, moves: 10 }, target)).toBe('won');
    expect(judge({ solved: true, timeMs: 1000, moves: 10 }, target)).toBe('draw');
    expect(judge({ solved: true, timeMs: 1100, moves: 1 }, target)).toBe('lost');
    expect(judge({ solved: false, timeMs: 1, moves: 1 }, target)).toBe('lost');
  });
  it('calcule les séries', () => {
    expect(computeStreaks([], '2026-12-09')).toEqual({ current: 0, best: 0 });
    expect(computeStreaks(['2026-12-07', '2026-12-08', '2026-12-09'], '2026-12-09')).toEqual({ current: 3, best: 3 });
    // La série d'hier reste vivante.
    expect(computeStreaks(['2026-12-07', '2026-12-08'], '2026-12-09')).toEqual({ current: 2, best: 2 });
    // Série rompue : l'actuelle tombe à 0 mais le record reste.
    expect(computeStreaks(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-07'], '2026-12-09')).toEqual({ current: 0, best: 3 });
    expect(computeStreaks(['2026-11-30', '2026-12-01'], '2026-12-01')).toEqual({ current: 2, best: 2 });
  });
});

describe('RateLimiter', () => {
  it('bloque au-delà de la limite puis rouvre à la fenêtre suivante', () => {
    let t = 0;
    const rl = new RateLimiter(() => t);
    expect(rl.hit('k', 2)).toBeNull();
    expect(rl.hit('k', 2)).toBeNull();
    expect(rl.hit('k', 2)).toBe(60);
    t = 30_000;
    expect(rl.hit('k', 2)).toBe(30);
    expect(rl.hit('autre', 2)).toBeNull();
    t = 60_000;
    expect(rl.hit('k', 2)).toBeNull();
  });
});

describe('SqliteRateLimiter', () => {
  const SECRET = 's'.repeat(40);
  const dir = mkdtempSync(path.join(tmpdir(), 'rl-'));
  const dbPath = path.join(dir, 'rl.db');
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const count = (st: Store): number => (st as unknown as { db: { prepare(s: string): { get(): { n: number } } } }).db.prepare('SELECT COUNT(*) AS n FROM rate_limits').get().n;

  it('partage les compteurs entre deux instances sur la même base, par route', () => {
    const s1 = new Store(dbPath);
    const s2 = new Store(dbPath);
    const a = new SqliteRateLimiter(s1, SECRET, () => 1000);
    const b = new SqliteRateLimiter(s2, SECRET, () => 1000);
    expect(a.hit('ip1', 2, 'ip')).toBeNull();
    expect(b.hit('ip1', 2, 'ip')).toBeNull();
    expect(a.hit('ip1', 2, 'ip')).toBe(60);
    expect(b.hit('ip1', 2, 'ip')).toBe(60);
    expect(b.hit('ip1', 2, 'session')).toBeNull();
    expect(b.hit('ip2', 2, 'ip')).toBeNull();
    s1.close();
    s2.close();
  });

  it('survit à un redémarrage, se réinitialise à la fenêtre suivante', () => {
    let t = 5_000_000;
    let st = new Store(dbPath);
    let rl = new SqliteRateLimiter(st, SECRET, () => t);
    expect(rl.hit('k', 1, 'r')).toBeNull();
    expect(rl.hit('k', 1, 'r')).toBe(60);
    st.close();
    st = new Store(dbPath);
    rl = new SqliteRateLimiter(st, SECRET, () => t);
    t += 20_000;
    expect(rl.hit('k', 1, 'r')).toBe(40);
    t += 40_000;
    expect(rl.hit('k', 1, 'r')).toBeNull();
    expect(rl.hit('k', 1, 'r')).toBe(60);
    st.close();
  });

  it('purge les fenêtres expirées seulement', () => {
    let t = 9_000_000;
    const st = new Store(':memory:');
    const rl = new SqliteRateLimiter(st, SECRET, () => t);
    rl.hit('vieux', 5);
    t += 30_000;
    rl.hit('recent', 5);
    t += 30_000;
    rl.sweep();
    expect(count(st)).toBe(1);
    t += 60_000;
    rl.sweep();
    expect(count(st)).toBe(0);
    st.close();
  });
});

describe('resolveSafe', () => {
  const root = path.resolve('/srv/dist');
  it('résout les chemins normaux', () => {
    expect(resolveSafe(root, '/')).toBe(root);
    expect(resolveSafe(root, '/assets/a.js')).toBe(path.join(root, 'assets', 'a.js'));
  });
  it.each(['/../etc/passwd', '/..%2fetc/passwd', '/%2e%2e/etc/passwd', '/a/..%2f..%2fb', '/a%00b', '/a\\b', '/.env', '/%2eenv', '/x/.git/config', '/%zz'])(
    'refuse %s',
    (p) => {
      expect(resolveSafe(root, p)).toBeNull();
    },
  );
});

describe('config', () => {
  const base = { SESSION_SECRET: 's'.repeat(32), ORQEA_API_URL: 'https://api.orqea.example/' };
  it('exige un secret long et une URL Orqea', () => {
    expect(() => loadConfig({ ...base, SESSION_SECRET: 'court' })).toThrow();
    expect(() => loadConfig({ ...base, ORQEA_API_URL: '' })).toThrow();
    expect(() => loadConfig({ ...base, ORQEA_API_URL: 'ftp://x' })).toThrow();
  });
  it('INACTIVE_PURGE_DAYS : 365 par défaut, configurable, 0 pour désactiver, invalide refusé', () => {
    expect(loadConfig(base).inactivePurgeDays).toBe(365);
    expect(loadConfig({ ...base, INACTIVE_PURGE_DAYS: '90' }).inactivePurgeDays).toBe(90);
    expect(loadConfig({ ...base, INACTIVE_PURGE_DAYS: '0' }).inactivePurgeDays).toBe(0);
    expect(() => loadConfig({ ...base, INACTIVE_PURGE_DAYS: '-1' })).toThrow();
    expect(() => loadConfig({ ...base, INACTIVE_PURGE_DAYS: 'abc' })).toThrow();
  });
  it('applique les valeurs par défaut sûres', () => {
    const c = loadConfig(base);
    expect(c.cookieSecure).toBe(true);
    expect(c.orqeaApiUrl).toBe('https://api.orqea.example');
    expect(c.frameAncestors).toBe("'self'");
    expect(loadConfig({ ...base, COOKIE_SECURE: 'false' }).cookieSecure).toBe(false);
  });
  it('valide FRAME_ANCESTORS', () => {
    expect(parseFrameAncestors('https://a.example  https://b.example')).toBe('https://a.example https://b.example');
    expect(() => parseFrameAncestors("https://a.example; script-src *")).toThrow();
  });
});
