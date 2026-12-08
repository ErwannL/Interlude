import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Store } from '../src/db.js';
import { startHarness, type Harness } from './harness.js';

const STEP = 301_000; // > 300 s
let h: Harness;
beforeEach(async () => {
  h = await startHarness();
});
afterEach(async () => {
  await h.close();
});

const meCalls = (): number => h.orqea.calls.filter((c) => c.route === '/api/apps/interlude/me').length;

describe('revalidation du jeton Orqea', () => {
  it('jeton révoqué : 401 à la requête suivant l\'intervalle, session supprimée', async () => {
    const cookie = await h.login('tok-alice');
    h.orqea.revoke('tok-alice');
    expect((await h.req('GET', '/api/me', { cookie })).status).toBe(200); // dans l'intervalle
    h.clock.t += STEP;
    const r = await h.req('GET', '/api/me', { cookie });
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ error: 'session_expired' });
    const db = new DatabaseSync(h.dbPath);
    const rows = db.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number };
    db.close();
    expect(Number(rows.n)).toBe(0);
    h.orqea.addUser('tok-alice', { user: { id: 'u-alice', displayName: 'Alice' }, board: { id: 'b1', name: 'Équipe 1' } });
    expect((await h.req('GET', '/api/me', { cookie })).status).toBe(401); // le cookie ne revit pas
  });

  it('dans l\'intervalle : aucun appel à Orqea', async () => {
    const cookie = await h.login('tok-alice');
    const before = meCalls();
    h.clock.t += 299_000;
    for (let i = 0; i < 3; i++) expect((await h.req('GET', '/api/me', { cookie })).status).toBe(200);
    expect(meCalls()).toBe(before);
  });

  it('succès : met à jour last_validated_at et le pseudonyme, un seul appel par intervalle', async () => {
    const cookie = await h.login('tok-alice');
    h.orqea.addUser('tok-alice', { user: { id: 'u-alice', displayName: 'Alice B.' }, board: { id: 'b1', name: 'Équipe 1' } });
    const before = meCalls();
    h.clock.t += STEP;
    const r = await h.req('GET', '/api/me', { cookie });
    expect(r.status).toBe(200);
    expect((r.body as { user: { displayName: string } }).user.displayName).toBe('Alice B.');
    await h.req('GET', '/api/me', { cookie });
    expect(meCalls()).toBe(before + 1);
    const db = new DatabaseSync(h.dbPath);
    const row = db.prepare('SELECT last_validated_at AS v FROM sessions').get() as { v: number };
    db.close();
    expect(Number(row.v)).toBe(h.clock.t);
  });

  it('Orqea en erreur 5xx : la requête est servie, avertissement sans jeton', async () => {
    const cookie = await h.login('tok-alice');
    h.orqea.forceStatus(503);
    h.clock.t += STEP;
    expect((await h.req('GET', '/api/me', { cookie })).status).toBe(200);
    expect(h.logs.some((l) => l.startsWith('warn orqea_revalidation_failed'))).toBe(true);
    expect(h.logs.join('\n')).not.toContain('tok-alice');
  });

  it('Orqea injoignable : la requête est servie', async () => {
    const cookie = await h.login('tok-alice');
    await h.orqea.close();
    h.clock.t += STEP;
    expect((await h.req('GET', '/api/me', { cookie })).status).toBe(200);
  });

  it('délai dépassé : fail-open', async () => {
    await h.close();
    h = await startHarness({ orqeaTimeoutMs: 200 });
    const cookie = await h.login('tok-alice');
    h.orqea.setDelay(1000);
    h.clock.t += STEP;
    expect((await h.req('GET', '/api/me', { cookie })).status).toBe(200);
  });

  it('le jeton n\'apparaît jamais dans les journaux (révocation comprise)', async () => {
    const cookie = await h.login('tok-bob');
    h.orqea.revoke('tok-bob');
    h.clock.t += STEP;
    await h.req('GET', '/api/me', { cookie });
    expect(h.logs.join('\n')).not.toContain('tok-bob');
  });

  it('intervalle 0 : revalidation à chaque requête', async () => {
    await h.close();
    h = await startHarness({ orqeaRevalidateMs: 0 });
    const cookie = await h.login('tok-alice');
    h.orqea.revoke('tok-alice');
    expect((await h.req('GET', '/api/me', { cookie })).status).toBe(401);
  });

  it('migration : une base existante sans last_validated_at est mise à niveau', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'interlude-mig-'));
    try {
      const p = path.join(dir, 'old.db');
      const old = new DatabaseSync(p);
      old.exec(`CREATE TABLE sessions (id_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, display_name TEXT NOT NULL, team_id TEXT NOT NULL, team_name TEXT NOT NULL, sealed_token TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
        INSERT INTO sessions VALUES ('h','u','U','t','T','x',1,9999999999999);`);
      old.close();
      const s = new Store(p);
      expect(s.getSession('h', 5)?.lastValidatedAt).toBe(0);
      s.close();
      new Store(p).close(); // idempotent
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
