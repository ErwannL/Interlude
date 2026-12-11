/** Stockage SQLite (node:sqlite). Toutes les requêtes sont paramétrées. */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { PlayMode } from '../../src/core/play-mode.js';
import { compareResults } from './ranking.js';
import { computeStandings, computeTeamBadges, type ResultRow } from './season.js';

export interface Player {
  id: string;
  displayName: string;
}

export interface SessionRow {
  idHash: string;
  userId: string;
  displayName: string;
  teamId: string;
  teamName: string;
  sealedToken: string;
  expiresAt: number;
  /** Dernière validation du jeton auprès d'Orqea (ms). */
  lastValidatedAt: number;
  /**
   * Cercle personnel donné par Orqea (identifiants, soi compris) : les seuls joueurs dont ce joueur voit les résultats,
   * messages et défis. `null` : Orqea n'en donne pas, toute l'équipe est visible.
   */
  circle: string[] | null;
}

/** Filtre SQL `AND <col> IN (...)` sur le cercle ; rien si le cercle est absent. */
function among(column: string, circle: readonly string[] | null | undefined): { sql: string; params: string[] } {
  if (!circle) return { sql: '', params: [] };
  return { sql: ` AND ${column} IN (${circle.map(() => '?').join(', ')})`, params: [...circle] };
}

function parseCircle(raw: unknown): string[] | null {
  if (raw === null || raw === undefined) return null;
  // Écrit par ce serveur seulement (JSON d'un tableau de chaînes).
  return JSON.parse(String(raw)) as string[];
}

export interface Entry {
  player: Player;
  timeMs: number;
  moves: number;
  solved: boolean;
}

export type ChallengeStatus = 'pending' | 'won' | 'lost' | 'draw';

export interface ChallengeOut {
  id: string;
  gameId: string;
  date: string;
  from: Player;
  toName?: string;
  target: { timeMs: number; moves: number };
  createdAt: string;
  status: ChallengeStatus;
  response?: { timeMs: number; moves: number; solved: boolean };
}

export interface FeedItem {
  at: string;
  player: Player;
  text: string;
}

type Row = Record<string, unknown>;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  team_id TEXT NOT NULL,
  team_name TEXT NOT NULL,
  sealed_token TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_validated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (team_id, user_id);
CREATE INDEX IF NOT EXISTS sessions_exp ON sessions (expires_at);
CREATE TABLE IF NOT EXISTS rate_limits (
  key_hash TEXT NOT NULL,
  route TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key_hash, route)
);
CREATE INDEX IF NOT EXISTS rate_limits_window ON rate_limits (window_start);
CREATE TABLE IF NOT EXISTS results (
  team_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  game_id TEXT NOT NULL,
  date TEXT NOT NULL,
  time_ms INTEGER NOT NULL,
  moves INTEGER NOT NULL,
  solved INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  relaxed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (team_id, user_id, game_id, date)
);
CREATE TABLE IF NOT EXISTS starts (
  team_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  date TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  PRIMARY KEY (team_id, user_id, game_id, date)
);
CREATE TABLE IF NOT EXISTS challenge_starts (
  challenge_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  PRIMARY KEY (challenge_id, user_id)
);
CREATE TABLE IF NOT EXISTS feed (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  text TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feed_team ON feed (team_id, id);
CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  from_user_id TEXT NOT NULL,
  from_name TEXT NOT NULL,
  game_id TEXT NOT NULL,
  date TEXT NOT NULL,
  to_name TEXT,
  target_time_ms INTEGER NOT NULL,
  target_moves INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL,
  resp_user_id TEXT,
  resp_time_ms INTEGER,
  resp_moves INTEGER,
  resp_solved INTEGER
);
CREATE INDEX IF NOT EXISTS challenges_team ON challenges (team_id, created_at);
CREATE TABLE IF NOT EXISTS consents (
  user_id TEXT PRIMARY KEY,
  notice_version INTEGER NOT NULL,
  accepted_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS challenges_team_page ON challenges (team_id, created_at, id);
`;

const MAX_FEED_PER_TEAM = 200;
/** Plafonds par joueur : un membre ne peut ni gonfler la base ni évincer les messages et défis des autres. */
const MAX_FEED_PER_USER = 20;
const MAX_CHALLENGES_PER_USER = 50;
const MAX_LIST = 50;
const MAX_BOARD = 200;
/** Plafond de lignes lues pour calculer saisons et badges d'une équipe (garde-fou mémoire). */
const MAX_SEASON_ROWS = 200_000;

const str = (v: unknown): string => String(v);
const num = (v: unknown): number => Number(v);

export class Store {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
    this.db.exec(SCHEMA);
    // Migration : les bases créées avant la revalidation n'ont pas la colonne (0 = à revalider à la prochaine requête).
    const cols = this.all('PRAGMA table_info(sessions)').map((c) => str(c['name']));
    if (!cols.includes('last_validated_at')) {
      this.db.exec('ALTER TABLE sessions ADD COLUMN last_validated_at INTEGER NOT NULL DEFAULT 0');
    }
    // Migration : cercle personnel (JSON des identifiants visibles). NULL = toute l'équipe, comme avant.
    if (!cols.includes('circle')) {
      this.db.exec('ALTER TABLE sessions ADD COLUMN circle TEXT');
    }
    // Migration : mode détendu (résultat non classé). Les résultats existants sont classés (0).
    const resultCols = this.all('PRAGMA table_info(results)').map((c) => str(c['name']));
    if (!resultCols.includes('relaxed')) {
      this.db.exec('ALTER TABLE results ADD COLUMN relaxed INTEGER NOT NULL DEFAULT 0');
    }
  }

  close(): void {
    this.db.close();
  }

  private all(sql: string, ...params: SQLInputValue[]): Row[] {
    return this.db.prepare(sql).all(...params) as Row[];
  }

  private get(sql: string, ...params: SQLInputValue[]): Row | undefined {
    return this.db.prepare(sql).get(...params) as Row | undefined;
  }

  private run(sql: string, ...params: SQLInputValue[]): number {
    return Number(this.db.prepare(sql).run(...params).changes);
  }

  // --- Sessions -------------------------------------------------------------

  createSession(s: SessionRow, now: number): void {
    this.run(
      'INSERT INTO sessions (id_hash, user_id, display_name, team_id, team_name, sealed_token, created_at, expires_at, last_validated_at, circle) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      s.idHash, s.userId, s.displayName, s.teamId, s.teamName, s.sealedToken, now, s.expiresAt, s.lastValidatedAt,
      s.circle ? JSON.stringify(s.circle) : null,
    );
    // Le pseudonyme affiché suit celui d'Orqea.
    this.run('UPDATE results SET display_name = ? WHERE team_id = ? AND user_id = ?', s.displayName, s.teamId, s.userId);
  }

  getSession(idHash: string, now: number): SessionRow | null {
    const r = this.get('SELECT * FROM sessions WHERE id_hash = ? AND expires_at > ?', idHash, now);
    if (!r) return null;
    return {
      idHash: str(r['id_hash']),
      userId: str(r['user_id']),
      displayName: str(r['display_name']),
      teamId: str(r['team_id']),
      teamName: str(r['team_name']),
      sealedToken: str(r['sealed_token']),
      expiresAt: num(r['expires_at']),
      lastValidatedAt: num(r['last_validated_at']),
      circle: parseCircle(r['circle']),
    };
  }

  /** Enregistre une validation réussie du jeton et rafraîchit le pseudonyme (session et résultats) et le cercle. */
  markSessionValidated(idHash: string, at: number, displayName: string, circle: string[] | null = null): void {
    const r = this.get('SELECT team_id, user_id FROM sessions WHERE id_hash = ?', idHash);
    if (!r) return;
    this.run(
      'UPDATE sessions SET last_validated_at = ?, display_name = ?, circle = ? WHERE id_hash = ?',
      at, displayName, circle ? JSON.stringify(circle) : null, idHash,
    );
    this.run('UPDATE sessions SET display_name = ? WHERE team_id = ? AND user_id = ?', displayName, str(r['team_id']), str(r['user_id']));
    this.run('UPDATE results SET display_name = ? WHERE team_id = ? AND user_id = ?', displayName, str(r['team_id']), str(r['user_id']));
  }

  deleteSession(idHash: string): void {
    this.run('DELETE FROM sessions WHERE id_hash = ?', idHash);
  }

  purgeExpiredSessions(now: number): void {
    this.run('DELETE FROM sessions WHERE expires_at <= ?', now);
  }

  // --- Limiteur de débit ----------------------------------------------------

  /**
   * Compte une requête dans la fenêtre fixe de (keyHash, route), de façon atomique (un seul upsert) : plusieurs
   * instances sur le même fichier voient le même compteur. Renvoie le début de fenêtre et le compte après incrément.
   */
  rateHit(keyHash: string, route: string, now: number, windowMs: number): { windowStart: number; count: number } {
    const r = this.get(
      `INSERT INTO rate_limits (key_hash, route, window_start, count) VALUES (?, ?, ?, 1)
       ON CONFLICT (key_hash, route) DO UPDATE SET
         count = CASE WHEN ? - window_start >= ? THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN ? - window_start >= ? THEN ? ELSE window_start END
       RETURNING window_start, count`,
      keyHash, route, now, now, windowMs, now, windowMs, now,
    );
    return { windowStart: num(r?.['window_start']), count: num(r?.['count']) };
  }

  /** Supprime les fenêtres expirées ; renvoie le nombre de lignes retirées. */
  purgeRateLimits(now: number, windowMs: number): number {
    return this.run('DELETE FROM rate_limits WHERE window_start <= ?', now - windowMs);
  }

  // --- Résultats ------------------------------------------------------------

  /** Insère un résultat ; renvoie false si le joueur en a déjà un pour ce jeu et ce jour (le premier compte). */
  submitResult(p: Player, teamId: string, r: { gameId: string; date: string; timeMs: number; moves: number; solved: boolean; mode?: PlayMode }, nowIso: string): boolean {
    const changes = this.run(
      'INSERT OR IGNORE INTO results (team_id, user_id, display_name, game_id, date, time_ms, moves, solved, created_at, relaxed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      teamId, p.id, p.displayName, r.gameId, r.date, r.timeMs, r.moves, r.solved ? 1 : 0, nowIso, r.mode === 'relaxed' ? 1 : 0,
    );
    return changes === 1;
  }

  /** Vrai si le joueur a déjà un résultat pour ce jeu et ce jour. */
  hasResult(teamId: string, userId: string, gameId: string, date: string): boolean {
    return this.get('SELECT 1 AS x FROM results WHERE team_id = ? AND user_id = ? AND game_id = ? AND date = ?', teamId, userId, gameId, date) !== undefined;
  }

  /** Résultat du joueur pour ce jeu et ce jour, ou null. */
  getResult(teamId: string, userId: string, gameId: string, date: string): { timeMs: number; moves: number; solved: boolean; relaxed: boolean } | null {
    const r = this.get('SELECT time_ms, moves, solved, relaxed FROM results WHERE team_id = ? AND user_id = ? AND game_id = ? AND date = ?', teamId, userId, gameId, date);
    return r ? { timeMs: num(r['time_ms']), moves: num(r['moves']), solved: num(r['solved']) === 1, relaxed: num(r['relaxed']) === 1 } : null;
  }

  /** Enregistre le départ (ms) d'un puzzle ; le premier départ fait foi. Renvoie l'instant retenu. */
  recordStart(teamId: string, userId: string, gameId: string, date: string, at: number): number {
    this.run('INSERT OR IGNORE INTO starts (team_id, user_id, game_id, date, started_at) VALUES (?, ?, ?, ?, ?)', teamId, userId, gameId, date, at);
    return this.getStart(teamId, userId, gameId, date) ?? at;
  }

  getStart(teamId: string, userId: string, gameId: string, date: string): number | null {
    const r = this.get('SELECT started_at FROM starts WHERE team_id = ? AND user_id = ? AND game_id = ? AND date = ?', teamId, userId, gameId, date);
    return r ? num(r['started_at']) : null;
  }

  /** Supprime les départs antérieurs à `date` (YYYY-MM-DD) : ils ne servent plus une fois la fenêtre de dates dépassée. */
  purgeStartsBefore(date: string): void {
    this.run('DELETE FROM starts WHERE date < ?', date);
  }

  leaderboard(teamId: string, gameId: string, date: string, circle?: readonly string[] | null): Entry[] {
    const only = among('user_id', circle);
    const rows = this.all(
      // Les résultats en mode détendu ne sont jamais classés.
      `SELECT user_id, display_name, time_ms, moves, solved FROM results WHERE team_id = ? AND game_id = ? AND date = ? AND relaxed = 0${only.sql} LIMIT ?`,
      teamId, gameId, date, ...only.params, MAX_BOARD,
    );
    const entries: Entry[] = rows.map((r) => ({
      player: { id: str(r['user_id']), displayName: str(r['display_name']) },
      timeMs: num(r['time_ms']),
      moves: num(r['moves']),
      solved: num(r['solved']) === 1,
    }));
    return entries.sort(
      (a, b) =>
        compareResults(a, b) ||
        a.player.displayName.localeCompare(b.player.displayName, 'en') ||
        (a.player.id < b.player.id ? -1 : a.player.id > b.player.id ? 1 : 0),
    );
  }

  /** Jours (YYYY-MM-DD) où l'utilisateur a résolu au moins un jeu, croissants. */
  solvedDays(teamId: string, userId: string): string[] {
    return this.all(
      'SELECT DISTINCT date FROM results WHERE team_id = ? AND user_id = ? AND solved = 1 ORDER BY date',
      teamId, userId,
    ).map((r) => str(r['date']));
  }

  /** Résultats de l'équipe, optionnellement ceux d'un mois (YYYY-MM, sur la date du puzzle). Base des saisons et des badges. */
  teamResults(teamId: string, month?: string, circle?: readonly string[] | null): ResultRow[] {
    const only = among('user_id', circle);
    const sql = `SELECT user_id, display_name, game_id, date, time_ms, moves, solved, relaxed FROM results WHERE team_id = ?${only.sql}`;
    const rows = month
      ? this.all(`${sql} AND date >= ? AND date <= ? LIMIT ?`, teamId, ...only.params, `${month}-01`, `${month}-31`, MAX_SEASON_ROWS)
      : this.all(`${sql} LIMIT ?`, teamId, ...only.params, MAX_SEASON_ROWS);
    return rows.map((r) => ({
      userId: str(r['user_id']),
      displayName: str(r['display_name']),
      gameId: str(r['game_id']),
      date: str(r['date']),
      timeMs: num(r['time_ms']),
      moves: num(r['moves']),
      solved: num(r['solved']) === 1,
      relaxed: num(r['relaxed']) === 1,
    }));
  }

  /** Badges et points de saison du joueur, recalculés depuis ses résultats (rien n'est stocké en plus). Aucune donnée d'un autre joueur. */
  private seasonExport(userId: string): { badges: Row[]; seasons: Row[] } {
    const badges: Row[] = [];
    const seasons: Row[] = [];
    const teams = this.all('SELECT DISTINCT team_id FROM results WHERE user_id = ? ORDER BY team_id', userId).map((r) => str(r['team_id']));
    for (const teamId of teams) {
      const rows = this.teamResults(teamId);
      for (const b of computeTeamBadges(rows).get(userId) ?? []) badges.push({ teamId, id: b.id, earnedOn: b.earnedOn });
      const months = [...new Set(rows.filter((r) => r.userId === userId && /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(r.date)).map((r) => r.date.slice(0, 7)))].sort();
      for (const month of months) {
        const mine = computeStandings(rows, month).find((s) => s.player.id === userId);
        if (mine) seasons.push({ teamId, month, rank: mine.rank, points: mine.points, wins: mine.wins, solved: mine.solved });
      }
    }
    return { badges, seasons };
  }

  // --- Fil d'équipe ---------------------------------------------------------

  addFeed(p: Player, teamId: string, text: string, at: string): void {
    this.run('INSERT INTO feed (team_id, user_id, display_name, text, at) VALUES (?, ?, ?, ?, ?)', teamId, p.id, p.displayName, text, at);
    this.run(
      'DELETE FROM feed WHERE team_id = ? AND user_id = ? AND id NOT IN (SELECT id FROM feed WHERE team_id = ? AND user_id = ? ORDER BY id DESC LIMIT ?)',
      teamId, p.id, teamId, p.id, MAX_FEED_PER_USER,
    );
    this.run(
      'DELETE FROM feed WHERE team_id = ? AND id NOT IN (SELECT id FROM feed WHERE team_id = ? ORDER BY id DESC LIMIT ?)',
      teamId, teamId, MAX_FEED_PER_TEAM,
    );
  }

  listFeed(teamId: string, circle?: readonly string[] | null): FeedItem[] {
    const only = among('user_id', circle);
    return this.all(
      `SELECT user_id, display_name, text, at FROM feed WHERE team_id = ?${only.sql} ORDER BY id DESC LIMIT ?`,
      teamId, ...only.params, MAX_LIST,
    ).map(
      (r) => ({ at: str(r['at']), player: { id: str(r['user_id']), displayName: str(r['display_name']) }, text: str(r['text']) }),
    );
  }

  // --- Défis ----------------------------------------------------------------

  createChallenge(
    p: Player,
    teamId: string,
    c: { gameId: string; date: string; toName?: string; target: { timeMs: number; moves: number } },
    nowIso: string,
  ): ChallengeOut {
    const id = randomUUID();
    this.run(
      "INSERT INTO challenges (id, team_id, from_user_id, from_name, game_id, date, to_name, target_time_ms, target_moves, created_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')",
      id, teamId, p.id, p.displayName, c.gameId, c.date, c.toName ?? null, c.target.timeMs, c.target.moves, nowIso,
    );
    this.run(
      'DELETE FROM challenges WHERE team_id = ? AND from_user_id = ? AND id NOT IN (SELECT id FROM challenges WHERE team_id = ? AND from_user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?)',
      teamId, p.id, teamId, p.id, MAX_CHALLENGES_PER_USER,
    );
    this.purgeOrphanChallengeStarts();
    const created = this.getChallenge(teamId, id);
    if (!created) throw new Error('challenge insert failed');
    return created;
  }

  /** Départ d'un défi pour un joueur : le premier fait foi. Renvoie l'instant retenu. */
  recordChallengeStart(challengeId: string, userId: string, at: number): number {
    this.run('INSERT OR IGNORE INTO challenge_starts (challenge_id, user_id, started_at) VALUES (?, ?, ?)', challengeId, userId, at);
    return this.getChallengeStart(challengeId, userId) ?? at;
  }

  getChallengeStart(challengeId: string, userId: string): number | null {
    const r = this.get('SELECT started_at FROM challenge_starts WHERE challenge_id = ? AND user_id = ?', challengeId, userId);
    return r ? num(r['started_at']) : null;
  }

  /** Supprime les départs de défis dont le défi n'existe plus (évincé ou supprimé avec son auteur). */
  purgeOrphanChallengeStarts(): void {
    this.run('DELETE FROM challenge_starts WHERE challenge_id NOT IN (SELECT id FROM challenges)');
  }

  private toChallenge(r: Row): ChallengeOut {
    const out: ChallengeOut = {
      id: str(r['id']),
      gameId: str(r['game_id']),
      date: str(r['date']),
      from: { id: str(r['from_user_id']), displayName: str(r['from_name']) },
      target: { timeMs: num(r['target_time_ms']), moves: num(r['target_moves']) },
      createdAt: str(r['created_at']),
      status: str(r['status']) as ChallengeStatus,
    };
    if (r['to_name'] !== null && r['to_name'] !== undefined) out.toName = str(r['to_name']);
    if (r['resp_time_ms'] !== null && r['resp_time_ms'] !== undefined) {
      out.response = { timeMs: num(r['resp_time_ms']), moves: num(r['resp_moves']), solved: num(r['resp_solved']) === 1 };
    }
    return out;
  }

  getChallenge(teamId: string, id: string): ChallengeOut | null {
    const r = this.get('SELECT * FROM challenges WHERE team_id = ? AND id = ?', teamId, id);
    return r ? this.toChallenge(r) : null;
  }

  /**
   * Page de défis de l'équipe, ordre stable (created_at décroissant, id décroissant).
   * `after` est la position (createdAt, id) du dernier élément déjà reçu ; la requête reste bornée à `teamId`.
   */
  listChallenges(
    teamId: string,
    limit: number,
    after?: { createdAt: string; id: string },
    circle?: readonly string[] | null,
  ): { items: ChallengeOut[]; hasMore: boolean } {
    const only = among('from_user_id', circle);
    const rows = after
      ? this.all(
          `SELECT * FROM challenges WHERE team_id = ?${only.sql} AND (created_at < ? OR (created_at = ? AND id < ?)) ORDER BY created_at DESC, id DESC LIMIT ?`,
          teamId, ...only.params, after.createdAt, after.createdAt, after.id, limit + 1,
        )
      : this.all(`SELECT * FROM challenges WHERE team_id = ?${only.sql} ORDER BY created_at DESC, id DESC LIMIT ?`, teamId, ...only.params, limit + 1);
    return { items: rows.slice(0, limit).map((r) => this.toChallenge(r)), hasMore: rows.length > limit };
  }

  /** Enregistre la réponse si le défi est encore en attente. Renvoie false sinon. */
  respondChallenge(
    teamId: string,
    id: string,
    responder: Player,
    resp: { timeMs: number; moves: number; solved: boolean },
    status: ChallengeStatus,
  ): boolean {
    return (
      this.run(
        "UPDATE challenges SET status = ?, resp_user_id = ?, resp_time_ms = ?, resp_moves = ?, resp_solved = ? WHERE team_id = ? AND id = ? AND status = 'pending'",
        status, responder.id, resp.timeMs, resp.moves, resp.solved ? 1 : 0, teamId, id,
      ) === 1
    );
  }

  // --- RGPD -----------------------------------------------------------------

  /** Version de la notice acceptée par le joueur, ou null s'il n'a rien accepté. */
  getConsentVersion(userId: string): number | null {
    const r = this.get('SELECT notice_version FROM consents WHERE user_id = ?', userId);
    return r ? num(r['notice_version']) : null;
  }

  /** Enregistre (ou remplace) l'acceptation de la notice : un seul enregistrement par joueur, la version la plus récente. */
  acceptConsent(userId: string, version: number, atIso: string): void {
    this.run(
      'INSERT INTO consents (user_id, notice_version, accepted_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET notice_version = excluded.notice_version, accepted_at = excluded.accepted_at',
      userId, version, atIso,
    );
  }

  /**
   * Comptes sans activité depuis `cutoffMs` : dernière session créée ou revalidée, dernier départ, dernier résultat,
   * dernier message, dernier défi, dernière acceptation. Une session encore valide compte comme activité.
   */
  inactiveUsers(cutoffMs: number, now: number): string[] {
    const last = new Map<string, number>();
    const bump = (id: unknown, ms: number): void => {
      const k = str(id);
      last.set(k, Math.max(last.get(k) ?? 0, Number.isFinite(ms) ? ms : 0));
    };
    for (const r of this.all('SELECT user_id, MAX(created_at) AS a, MAX(last_validated_at) AS b, MAX(expires_at) AS c FROM sessions GROUP BY user_id')) {
      bump(r['user_id'], num(r['a']));
      bump(r['user_id'], num(r['b']));
      // Une session encore valide est une activité en cours.
      if (num(r['c']) > now) bump(r['user_id'], now);
    }
    for (const r of this.all('SELECT user_id, MAX(started_at) AS a FROM starts GROUP BY user_id')) bump(r['user_id'], num(r['a']));
    for (const r of this.all('SELECT user_id, MAX(started_at) AS a FROM challenge_starts GROUP BY user_id')) bump(r['user_id'], num(r['a']));
    const iso = (sql: string): void => {
      for (const r of this.all(sql)) bump(r['user_id'], Date.parse(str(r['a'])));
    };
    iso('SELECT user_id, MAX(created_at) AS a FROM results GROUP BY user_id');
    iso('SELECT user_id, MAX(at) AS a FROM feed GROUP BY user_id');
    iso('SELECT from_user_id AS user_id, MAX(created_at) AS a FROM challenges GROUP BY from_user_id');
    iso('SELECT user_id, MAX(accepted_at) AS a FROM consents GROUP BY user_id');
    return [...last].filter(([, ms]) => ms < cutoffMs).map(([id]) => id).sort();
  }

  /** Toutes les données du joueur, dans toutes les équipes où il a joué (l'identifiant Orqea est unique). */
  exportUser(userId: string): {
    sessions: Row[];
    results: Row[];
    starts: Row[];
    challengeStarts: Row[];
    consents: Row[];
    feed: Row[];
    challengesSent: Row[];
    challengesAnswered: Row[];
    badges: Row[];
    seasons: Row[];
  } {
    return {
      ...this.seasonExport(userId),
      // Sessions : champs non secrets uniquement. `id_hash` (empreinte du cookie) et `sealed_token` (jeton Orqea scellé) ne sortent jamais.
      sessions: this.all(
        'SELECT team_id AS teamId, team_name AS teamName, display_name AS displayName, created_at AS createdAt, expires_at AS expiresAt, last_validated_at AS lastValidatedAt FROM sessions WHERE user_id = ? ORDER BY created_at, team_id',
        userId,
      ).map((r) => ({
        ...r,
        createdAt: new Date(num(r['createdAt'])).toISOString(),
        expiresAt: new Date(num(r['expiresAt'])).toISOString(),
        lastValidatedAt: num(r['lastValidatedAt']) > 0 ? new Date(num(r['lastValidatedAt'])).toISOString() : null,
      })),
      results: this.all(
        'SELECT team_id AS teamId, game_id AS gameId, date, time_ms AS timeMs, moves, solved, relaxed, created_at AS createdAt FROM results WHERE user_id = ? ORDER BY date, game_id, team_id',
        userId,
      ).map((r) => ({ ...r, solved: num(r['solved']) === 1, relaxed: num(r['relaxed']) === 1 })),
      starts: this.all(
        'SELECT team_id AS teamId, game_id AS gameId, date, started_at AS startedAt FROM starts WHERE user_id = ? ORDER BY date, game_id, team_id',
        userId,
      ).map((r) => ({ ...r, startedAt: new Date(num(r['startedAt'])).toISOString() })),
      challengeStarts: this.all(
        'SELECT challenge_id AS challengeId, started_at AS startedAt FROM challenge_starts WHERE user_id = ? ORDER BY started_at, challenge_id',
        userId,
      ).map((r) => ({ ...r, startedAt: new Date(num(r['startedAt'])).toISOString() })),
      consents: this.all('SELECT notice_version AS noticeVersion, accepted_at AS acceptedAt FROM consents WHERE user_id = ?', userId),
      feed: this.all('SELECT team_id AS teamId, text, at FROM feed WHERE user_id = ? ORDER BY id', userId),
      challengesSent: this.all('SELECT * FROM challenges WHERE from_user_id = ? ORDER BY created_at', userId).map((r) => ({
        teamId: str(r['team_id']),
        ...this.toChallenge(r),
      })),
      challengesAnswered: this.all('SELECT * FROM challenges WHERE resp_user_id = ? ORDER BY created_at', userId).map((r) => ({
        teamId: str(r['team_id']),
        ...this.toChallenge(r),
      })),
    };
  }

  /** Supprime toutes les données de l'utilisateur (toutes équipes) et ses sessions. Les réponses à des défis tiers sont effacées (défi remis en attente). */
  deleteUser(userId: string): void {
    this.db.exec('BEGIN');
    try {
      this.run('DELETE FROM results WHERE user_id = ?', userId);
      this.run('DELETE FROM starts WHERE user_id = ?', userId);
      this.run('DELETE FROM feed WHERE user_id = ?', userId);
      this.run('DELETE FROM challenges WHERE from_user_id = ?', userId);
      this.run('DELETE FROM challenge_starts WHERE user_id = ?', userId);
      this.run('DELETE FROM challenge_starts WHERE challenge_id NOT IN (SELECT id FROM challenges)');
      this.run(
        "UPDATE challenges SET status = 'pending', resp_user_id = NULL, resp_time_ms = NULL, resp_moves = NULL, resp_solved = NULL WHERE resp_user_id = ?",
        userId,
      );
      this.run('DELETE FROM sessions WHERE user_id = ?', userId);
      this.run('DELETE FROM consents WHERE user_id = ?', userId);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}
