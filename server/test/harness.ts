import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp, type App } from '../src/app.js';
import type { Config } from '../src/config.js';
import { NOTICE_VERSION } from '../src/consent.js';
import { Store } from '../src/db.js';
import { createOrqeaClient } from '../src/orqea.js';
import { startFakeOrqea, type FakeOrqea } from './fake-orqea.js';

export const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
/** Horloge de test : 2026-12-09 12:00 UTC. */
export const T0 = Date.UTC(2026, 11, 9, 12, 0, 0);

export interface Harness {
  base: string;
  orqea: FakeOrqea;
  store: Store;
  app: App;
  dir: string;
  dbPath: string;
  logs: string[];
  clock: { t: number };
  config: Config;
  /** Insère directement un résultat résolu (aucune vérification) : prérequis d'un défi, dont la cible est le résultat de l'auteur. */
  seedSolved(user: { id: string; displayName: string }, teamId: string, gameId: string, date: string, timeMs?: number, moves?: number): void;
  /** Crée une session pour le jeton donné ; renvoie le cookie `interlude_sid=...`. La notice est acceptée par défaut (`{ consent: false }` pour la laisser en attente). */
  login(token: string, opts?: { consent?: boolean }): Promise<string>;
  req(method: string, route: string, opts?: { cookie?: string; body?: unknown; raw?: string; headers?: Record<string, string>; csrf?: boolean }): Promise<{
    status: number;
    body: unknown;
    headers: Headers;
    text: string;
  }>;
  close(): Promise<void>;
}

export async function startHarness(overrides: Partial<Config> = {}): Promise<Harness> {
  const dir = mkdtempSync(path.join(tmpdir(), 'interlude-test-'));
  const staticDir = path.join(dir, 'dist');
  mkdirSync(path.join(staticDir, 'assets'), { recursive: true });
  writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>Interlude</title>');
  writeFileSync(path.join(staticDir, 'assets', 'app-abcdef12.js'), 'console.log(1)');
  writeFileSync(path.join(dir, 'secret.txt'), 'TOP-SECRET');
  writeFileSync(path.join(staticDir, '.env'), 'HIDDEN');

  const orqea = await startFakeOrqea();
  orqea.addUser('tok-alice', { user: { id: 'u-alice', displayName: 'Alice' }, board: { id: 'b1', name: 'Équipe 1' } });
  orqea.addUser('tok-bob', { user: { id: 'u-bob', displayName: 'Bob' }, board: { id: 'b1', name: 'Équipe 1' } });
  orqea.addUser('tok-carol', { user: { id: 'u-carol', displayName: 'Carol' }, board: { id: 'b2', name: 'Équipe 2' } });

  const dbPath = path.join(dir, 'data', 'interlude.db');
  const config: Config = {
    port: 0,
    host: '127.0.0.1',
    orqeaApiUrl: orqea.url,
    sessionSecret: SECRET,
    dbPath,
    cookieSecure: false,
    frameAncestors: "'self' https://app.orqea.example",
    staticDir,
    orqeaAppUrl: 'https://app.orqea.example/',
    trustProxy: false,
    sessionTtlMs: 12 * 3_600_000,
    orqeaTimeoutMs: 5000,
    orqeaRevalidateMs: 300_000,
    rateLimitPerMin: 1000,
    userRateLimitPerMin: 1000,
    sessionRateLimitPerMin: 1000,
    inactivePurgeDays: 365,
    ...overrides,
  };
  const store = new Store(dbPath);
  const clock = { t: T0 };
  const logs: string[] = [];
  const app = createApp({
    config,
    store,
    orqea: createOrqeaClient(orqea.url, config.orqeaTimeoutMs),
    now: () => clock.t,
    log: (l) => logs.push(l),
  });
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;

  const req: Harness['req'] = async (method, route, opts = {}) => {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    if (opts.cookie) headers['Cookie'] = opts.cookie;
    if (method !== 'GET' && method !== 'HEAD' && opts.csrf !== false) headers['X-Interlude'] = '1';
    let body: string | undefined;
    if (opts.raw !== undefined) {
      body = opts.raw;
      headers['Content-Type'] ??= 'application/json';
    } else if (opts.body !== undefined) {
      body = JSON.stringify(opts.body);
      headers['Content-Type'] ??= 'application/json';
    }
    const res = await fetch(base + route, { method, headers, ...(body !== undefined ? { body } : {}), redirect: 'manual' });
    const text = await res.text();
    const parsed = ((): unknown => {
      try {
        return text ? (JSON.parse(text) as unknown) : null;
      } catch {
        return null;
      }
    })();
    return { status: res.status, body: parsed, headers: res.headers, text };
  };

  const login = async (token: string, opts: { consent?: boolean } = {}): Promise<string> => {
    const r = await req('POST', '/api/session', { body: { orqeaToken: token } });
    if (r.status !== 201) throw new Error(`login failed: ${r.status} ${r.text}`);
    const cookie = r.headers.get('set-cookie') ?? '';
    const sid = cookie.split(';')[0] ?? '';
    if (opts.consent !== false) {
      const c = await req('POST', '/api/consent', { cookie: sid, body: { version: NOTICE_VERSION } });
      if (c.status !== 200) throw new Error(`consent failed: ${c.status} ${c.text}`);
    }
    return sid;
  };

  return {
    base, orqea, store, app, dir, dbPath, logs, clock, config, login, req,
    seedSolved: (user, teamId, gameId, date, timeMs = 60_000, moves = 20) => {
      store.submitResult(user, teamId, { gameId, date, timeMs, moves, solved: true }, new Date(clock.t).toISOString());
    },
    close: async () => {
      await app.close();
      store.close();
      await orqea.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
