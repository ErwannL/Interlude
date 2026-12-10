/**
 * Garde-fou RGPD : chaque table du schéma SQLite doit être couverte par l'export ET par la suppression du compte.
 * Le test lit `sqlite_master`, remplit chaque table de lignes marquées (une par colonne « utilisateur ») puis exige que
 * `exportUser` les restitue et que `deleteUser` les efface. Une nouvelle table non traitée fait échouer le test ; si elle
 * n'a vraiment aucune donnée personnelle, il faut l'ajouter à NOT_PERSONAL avec une justification.
 */
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { Store } from '../src/db.js';
import { SqliteRateLimiter } from '../src/ratelimit.js';

const USER = 'u-rgpd';
const OTHER = 'u-autre';

/** Tables sans donnée personnelle, exemptées de l'export et de la suppression. Chaque entrée doit être justifiée. */
const NOT_PERSONAL: Readonly<Record<string, string>> = {
  rate_limits:
    'compteurs de limitation de débit : la clé (IP ou utilisateur) n’est stockée que sous forme de HMAC-SHA256 avec un secret serveur, jamais en clair ; lignes purgées après une minute',
};

/** Colonnes qui n'ont pas le droit de figurer dans l'export (secrets), par table. Chaque entrée doit être justifiée. */
const SECRET_COLUMNS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  sessions: {
    id_hash: 'empreinte SHA-256 du cookie de session : donner son hachage à un tiers affaiblirait la session',
    sealed_token: 'jeton Orqea scellé (AES-GCM) : un secret, jamais exporté',
  },
};

interface Col {
  name: string;
  type: string;
  pk: number;
}

const rawDb = (store: Store): DatabaseSync => (store as unknown as { db: DatabaseSync }).db;
const q = (name: string): string => `"${name.replaceAll('"', '""')}"`;

function schemaTables(db: DatabaseSync): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[]).map(
    (r) => r.name,
  );
}

function columns(db: DatabaseSync, table: string): Col[] {
  return (db.prepare(`PRAGMA table_info(${q(table)})`).all() as unknown as Col[]).map((c) => ({ name: c.name, type: c.type, pk: c.pk }));
}

/** Une colonne « utilisateur » désigne un joueur : `user_id`, `from_user_id`, `resp_user_id`... */
const isUserColumn = (name: string): boolean => name === 'user_id' || name.endsWith('_user_id');

/** Insère une ligne marquée ; `userCol` reçoit USER (ou OTHER si null), les autres colonnes « utilisateur » reçoivent OTHER. */
function seedRow(db: DatabaseSync, table: string, cols: Col[], tag: string, userCol: string | null): void {
  const names: string[] = [];
  const values: (string | number)[] = [];
  for (const c of cols) {
    // Clé entière automatique (AUTOINCREMENT) : laissée à SQLite.
    if (c.pk === 1 && /^INT/i.test(c.type) && cols.filter((x) => x.pk > 0).length === 1) continue;
    names.push(q(c.name));
    if (isUserColumn(c.name)) values.push(c.name === userCol ? USER : OTHER);
    else if (/^INT/i.test(c.type)) values.push(1);
    else values.push(`${tag}:${table}.${c.name}`);
  }
  db.prepare(`INSERT INTO ${q(table)} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...values);
}

describe('RGPD : toutes les tables du schéma sont exportées et supprimées', () => {
  const store = new Store(':memory:');
  const db = rawDb(store);
  const tables = schemaTables(db);
  const personal = tables.filter((t) => !(t in NOT_PERSONAL));

  it('le schéma contient des tables (le test lit bien sqlite_master)', () => {
    expect(tables).toEqual(expect.arrayContaining(['sessions', 'results', 'starts', 'challenge_starts', 'feed', 'challenges']));
  });

  it('les exemptions de NOT_PERSONAL et SECRET_COLUMNS visent des tables et colonnes existantes, justifiées', () => {
    for (const [t, why] of Object.entries(NOT_PERSONAL)) {
      expect(tables, `NOT_PERSONAL : table inconnue ${t}`).toContain(t);
      expect(why.length, `justification de ${t}`).toBeGreaterThan(10);
    }
    for (const [t, cs] of Object.entries(SECRET_COLUMNS)) {
      expect(tables, `SECRET_COLUMNS : table inconnue ${t}`).toContain(t);
      for (const [c, why] of Object.entries(cs)) {
        expect(columns(db, t).map((x) => x.name), `SECRET_COLUMNS : colonne inconnue ${t}.${c}`).toContain(c);
        expect(why.length).toBeGreaterThan(10);
      }
    }
  });

  it('rate_limits ne contient que des clés hachées (aucune IP ni identifiant en clair)', () => {
    expect(columns(db, 'rate_limits').map((c) => c.name).sort()).toEqual(['count', 'key_hash', 'route', 'window_start']);
    const rl = new SqliteRateLimiter(store, 'x'.repeat(40));
    rl.hit('203.0.113.7', 5, 'ip');
    rl.hit('team-1:user-alice', 5, 'user');
    const rows = db.prepare('SELECT * FROM rate_limits').all() as { key_hash: string }[];
    expect(rows.length).toBeGreaterThanOrEqual(2);
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain('203.0.113.7');
    expect(dump).not.toContain('alice');
    for (const r of rows) expect(r.key_hash).toMatch(/^[0-9a-f]{64}$/);
    db.exec('DELETE FROM rate_limits');
  });

  it('chaque table non exemptée porte une colonne utilisateur (sinon : l’ajouter à NOT_PERSONAL, avec justification)', () => {
    for (const t of personal) {
      expect(columns(db, t).some((c) => isUserColumn(c.name)), `table « ${t} » sans colonne *user_id : à justifier dans NOT_PERSONAL`).toBe(true);
    }
  });

  it('l’export restitue chaque table, sans les secrets ni les données des autres joueurs', () => {
    for (const t of personal) {
      const cols = columns(db, t);
      for (const [i, uc] of cols.filter((c) => isUserColumn(c.name)).entries()) seedRow(db, t, cols, `M${i}`, uc.name);
      seedRow(db, t, cols, 'X', null); // un autre joueur
    }
    const json = JSON.stringify(store.exportUser(USER));
    for (const t of personal) {
      const secrets = SECRET_COLUMNS[t] ?? {};
      const visible = columns(db, t).filter((c) => !isUserColumn(c.name) && !/^INT/i.test(c.type) && !(c.name in secrets));
      expect(
        visible.some((c) => json.includes(`M0:${t}.${c.name}`) || json.includes(`M1:${t}.${c.name}`) || json.includes(`M2:${t}.${c.name}`)),
        `la table « ${t} » n'est pas dans exportUser`,
      ).toBe(true);
      for (const c of Object.keys(secrets)) expect(json, `secret ${t}.${c} exporté`).not.toContain(`:${t}.${c}`);
    }
    expect(json, 'données d’un autre joueur dans l’export').not.toContain('X:');
  });

  it('la suppression du compte efface (ou anonymise) chaque table', () => {
    store.deleteUser(USER);
    for (const t of personal) {
      const userCols = columns(db, t).filter((c) => isUserColumn(c.name));
      const where = userCols.map((c) => `${q(c.name)} = ?`).join(' OR ');
      const n = (db.prepare(`SELECT COUNT(*) AS n FROM ${q(t)} WHERE ${where}`).get(...userCols.map(() => USER)) as { n: number }).n;
      expect(n, `la table « ${t} » garde des lignes du joueur après deleteUser`).toBe(0);
    }
    expect(JSON.stringify(store.exportUser(USER)), 'export non vide après suppression').not.toMatch(/M\d:/);
  });
});
