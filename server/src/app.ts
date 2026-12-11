import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { z } from 'zod';
import { PLAY_MODES, supportsRelaxed } from '../../src/core/play-mode.js';
import type { Config } from './config.js';
import { CONSENT_EXEMPT_PATHS, NOTICE_VERSION } from './consent.js';
import { deriveKey, hashSessionId, newSessionId, seal, unseal } from './crypto.js';
import type { ChallengeOut, Player, SessionRow, Store } from './db.js';
import { GAME_IDS, MAX_MOVES, MAX_NAME, MAX_TEXT, MAX_TIME_MS } from './games.js';
import { circleIds, type OrqeaClient } from './orqea.js';
import { SqliteRateLimiter } from './ratelimit.js';
import { computeStreaks, judge } from './ranking.js';
import { BADGE_IDS, POINTS, computeStandings, computeTeamBadges, isMonth, monthOf, seasonInfo } from './season.js';
import { ROBOTS_TAG, ROBOTS_TXT, findLegalByPath, gateCsp, pickLang, renderGate, renderLegal } from './gate.js';
import { serveStatic } from './static.js';
import { verifySolution } from './verify.js';

export const MAX_BODY_BYTES = 16 * 1024;
export const COOKIE_NAME = 'interlude_sid';
const DAY_MS = 86_400_000;
/** Fenêtre de dates acceptées pour un résultat ou un défi : 30 jours en arrière, 1 jour en avant (fuseaux). */
const PAST_DAYS = 30;
const FUTURE_DAYS = 1;

export interface AppDeps {
  config: Config;
  store: Store;
  orqea: OrqeaClient;
  now?: () => number;
  /** Journal : une ligne par requête (méthode, chemin sans requête, statut). Jamais d'en-tête ni de corps. */
  log?: (line: string) => void;
}

export interface App {
  server: Server;
  close(): Promise<void>;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(code);
  }
}

// --- Schémas d'entrée --------------------------------------------------------

const cleanText = (s: string, max: number): string =>
  s
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  });
const gameId = z.enum(GAME_IDS);
const timeMs = z.number().int().min(0).max(MAX_TIME_MS);
const moves = z.number().int().min(0).max(MAX_MOVES);

/** Même charset et même longueur que le front (src/orqea/token.ts) et que CONTRAT_ORQEA.md §2. */
const tokenSchema = z.string().regex(/^[A-Za-z0-9._~+/=-]{1,8192}$/);
const sessionBody = z.strictObject({ orqeaToken: tokenSchema });
/** `timeMs` et `moves` du client sont acceptés (compatibilité) mais ne servent pas au classement : voir /api/results. */
const resultBody = z.strictObject({
  gameId,
  date: day,
  timeMs,
  moves,
  solved: z.boolean(),
  solution: z.unknown().optional(),
  // Mode détendu (WCAG 2.2.1) : résultat jamais classé, mais compté pour les séries. Absent = normal.
  mode: z.enum(PLAY_MODES).default('normal'),
});
/** Saison demandée (YYYY-MM, mois réel) ; défaut : le mois courant. Paramètres inconnus ignorés. */
const seasonQuery = z.object({ month: z.string().refine(isMonth).optional() });
/** `me` : mes badges seulement ; `team` : aussi ceux des coéquipiers. */
const badgesQuery = z.object({ scope: z.enum(['me', 'team']).default('me') });
const consentBody = z.strictObject({ version: z.number().int().min(1) });
const leaderboardQuery = z.object({ game: gameId, date: day });
const feedBody = z.strictObject({
  text: z
    .string()
    .max(2000)
    .transform((s) => cleanText(s, MAX_TEXT))
    .pipe(z.string().min(1)),
});
const challengeBody = z.strictObject({
  gameId,
  date: day,
  toName: z
    .string()
    .max(200)
    .transform((s) => cleanText(s, MAX_NAME))
    .pipe(z.string().min(1))
    .optional(),
  // Accepté par compatibilité, jamais lu : la cible est le résultat vérifié de l'auteur.
  target: z.strictObject({ timeMs, moves }).optional(),
});
/** `timeMs` et `moves` du client sont ignorés (sauf `moves` pour un défi raté) : voir /api/challenges/:id/respond. */
const respondBody = z.strictObject({
  timeMs: timeMs.optional(),
  moves: moves.optional(),
  solved: z.boolean(),
  solution: z.unknown().optional(),
});
export const CHALLENGE_PAGE_DEFAULT = 20;
export const CHALLENGE_PAGE_MAX = 50;
const cursorPayload = z.strictObject({
  createdAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/),
  id: z.string().regex(/^[0-9a-f-]{36}$/),
});
/** Curseur opaque : base64url de {createdAt,id}, revalidé strictement à chaque requête. */
const cursorParam = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,300}$/)
  .transform((raw, ctx) => {
    try {
      const r = cursorPayload.safeParse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
      if (r.success) return r.data;
    } catch {
      // JSON illisible : refus ci-dessous
    }
    ctx.addIssue({ code: 'custom', message: 'invalid_cursor' });
    return z.NEVER;
  });
/** Paramètres inconnus ignorés (comme ailleurs) : jamais d'équipe lue depuis la requête. */
const challengesQuery = z.object({
  cursor: cursorParam.optional(),
  limit: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(CHALLENGE_PAGE_MAX))
    .optional(),
});
export const encodeCursor = (c: { createdAt: string; id: string }): string =>
  Buffer.from(JSON.stringify({ createdAt: c.createdAt, id: c.id }), 'utf8').toString('base64url');
const challengeId = z.string().regex(/^[0-9a-f-]{36}$/);

// --- Utilitaires HTTP --------------------------------------------------------

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string | string[]> = {}): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(payload);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const type = req.headers['content-type'] ?? '';
  if (!/^application\/json\s*(;|$)/i.test(type)) throw new HttpError(415, 'unsupported_media_type');
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, 'payload_too_large', { Connection: 'close' });
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'payload_too_large', { Connection: 'close' });
    chunks.push(buf);
  }
  if (size === 0) throw new HttpError(400, 'invalid_body');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new HttpError(400, 'invalid_input');
  return r.data;
}

function readCookie(req: IncomingMessage, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// --- Application -------------------------------------------------------------

export function createApp(deps: AppDeps): App {
  const { config, store, orqea } = deps;
  const now = deps.now ?? Date.now;
  const log = deps.log ?? ((line: string): void => console.log(line));
  const key = deriveKey(config.sessionSecret);
  // Un seul limiteur partagé via SQLite ; la route distingue les seaux (session, ip, user).
  const limiter = new SqliteRateLimiter(store, config.sessionSecret, now);

  const csp = `default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors ${config.frameAncestors}`;

  function clientIp(req: IncomingMessage): string {
    if (config.trustProxy) {
      const fwd = req.headers['x-forwarded-for'];
      const last = (Array.isArray(fwd) ? fwd.join(',') : (fwd ?? '')).split(',').pop()?.trim();
      if (last) return last;
    }
    return req.socket.remoteAddress ?? 'unknown';
  }

  function cookieHeader(value: string, maxAgeSec: number): string {
    return `${COOKIE_NAME}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}${config.cookieSecure ? '; Secure' : ''}`;
  }

  function authenticate(req: IncomingMessage): SessionRow | null {
    const sid = readCookie(req, COOKIE_NAME);
    if (!sid || !/^[A-Za-z0-9_-]{43}$/.test(sid)) return null;
    return store.getSession(hashSessionId(sid), now());
  }

  const inflight = new Map<string, Promise<boolean>>();

  /**
   * Revalide le jeton auprès d'Orqea si la dernière validation est plus vieille que ORQEA_REVALIDATE_SECONDS.
   * 401/403 (ou identité différente) : session et jeton scellé supprimés, renvoie false.
   * Erreur réseau, délai dépassé, 5xx ou réponse invalide : on continue de servir (disponibilité d'abord), avec un avertissement
   * sans jeton. Les requêtes concurrentes d'une même session partagent un seul appel.
   */
  async function revalidate(session: SessionRow): Promise<SessionRow | null> {
    if (now() - session.lastValidatedAt < config.orqeaRevalidateMs) return session;
    let pending = inflight.get(session.idHash);
    if (!pending) {
      pending = (async (): Promise<boolean> => {
        const token = unseal(key, session.sealedToken, session.idHash);
        if (token === null) return false;
        const r = await orqea.me(token);
        if (r.ok) {
          if (r.data.user.id !== session.userId || r.data.board.id !== session.teamId) return false;
          const name = cleanText(r.data.user.displayName, MAX_NAME) || 'Joueur';
          store.markSessionValidated(session.idHash, now(), name, circleIds(r.data));
          return true;
        }
        if (r.reason === 'unauthorized') return false;
        log(`warn orqea_revalidation_failed reason=${r.reason} (session conservée)`);
        return true;
      })().finally(() => inflight.delete(session.idHash));
      inflight.set(session.idHash, pending);
    }
    if (await pending) return store.getSession(session.idHash, now());
    store.deleteSession(session.idHash);
    return null;
  }

  /** Acceptation de la notice : `accepted` est faux tant que le joueur n'a pas accepté la version courante. */
  const consentOf = (userId: string): { version: number; accepted: boolean } => ({
    version: NOTICE_VERSION,
    accepted: (store.getConsentVersion(userId) ?? 0) >= NOTICE_VERSION,
  });

  /** Un défi existe pour ce joueur s'il est de son équipe ET, avec un cercle, lancé par quelqu'un de son cercle. */
  function visibleChallenge(session: SessionRow, id: string): ChallengeOut {
    const challenge = store.getChallenge(session.teamId, id);
    if (!challenge || (session.circle && !session.circle.includes(challenge.from.id))) throw new HttpError(404, 'not_found');
    return challenge;
  }

  const playerOf = (s: SessionRow): Player => ({ id: s.userId, displayName: s.displayName });

  function checkDateWindow(date: string): void {
    const t = now();
    if (date < dayKey(t - PAST_DAYS * DAY_MS) || date > dayKey(t + FUTURE_DAYS * DAY_MS)) {
      throw new HttpError(400, 'date_out_of_range');
    }
  }

  // POST /api/session
  async function createSession(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const { orqeaToken } = parse(sessionBody, await readJsonBody(req));
    const me = await orqea.me(orqeaToken);
    if (!me.ok) {
      if (me.reason === 'unauthorized') throw new HttpError(401, 'invalid_token');
      throw new HttpError(502, me.reason === 'invalid' ? 'orqea_invalid_response' : 'orqea_unavailable');
    }
    const previous = authenticate(req);
    if (previous) store.deleteSession(previous.idHash);

    const sid = newSessionId();
    const idHash = hashSessionId(sid);
    const t = now();
    const row: SessionRow = {
      idHash,
      userId: me.data.user.id,
      displayName: cleanText(me.data.user.displayName, MAX_NAME) || 'Joueur',
      teamId: me.data.board.id,
      teamName: me.data.board.name,
      sealedToken: seal(key, orqeaToken, idHash),
      expiresAt: t + config.sessionTtlMs,
      lastValidatedAt: t,
      circle: circleIds(me.data),
    };
    store.createSession(row, t);
    sendJson(
      res,
      201,
      { user: playerOf(row), team: { id: row.teamId, name: row.teamName }, consent: consentOf(row.userId) },
      { 'Set-Cookie': cookieHeader(sid, Math.floor(config.sessionTtlMs / 1000)) },
    );
  }

  async function handleApi(req: IncomingMessage, res: ServerResponse, pathname: string, url: URL): Promise<void> {
    const method = req.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      if (req.headers['x-interlude'] !== '1') throw new HttpError(403, 'csrf');
    }

    if (pathname === '/api/session') {
      if (method === 'POST') {
        const wait = limiter.hit(clientIp(req), config.sessionRateLimitPerMin, 'session');
        if (wait !== null) throw new HttpError(429, 'rate_limited', { 'Retry-After': String(wait) });
        return createSession(req, res);
      }
      if (method === 'DELETE') {
        const s = authenticate(req);
        if (s) store.deleteSession(s.idHash);
        res.writeHead(204, { 'Set-Cookie': cookieHeader('', 0), 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      throw new HttpError(405, 'method_not_allowed', { Allow: 'POST, DELETE' });
    }

    const first = authenticate(req);
    if (!first) throw new HttpError(401, 'unauthenticated');
    const session = await revalidate(first);
    if (!session) throw new HttpError(401, 'session_expired');
    const wait = limiter.hit(`${session.teamId}:${session.userId}`, config.userRateLimitPerMin, 'user');
    if (wait !== null) throw new HttpError(429, 'rate_limited', { 'Retry-After': String(wait) });
    const me = playerOf(session);
    const nowIso = new Date(now()).toISOString();

    const isGet = method === 'GET' || method === 'HEAD';
    const only = (...allowed: string[]): void => {
      if (!allowed.includes(method)) throw new HttpError(405, 'method_not_allowed', { Allow: allowed.join(', ') });
    };

    // Information et acceptation préalables : hors session, compte, export, suppression et acceptation, rien n'est servi avant.
    if (!CONSENT_EXEMPT_PATHS.includes(pathname) && !consentOf(session.userId).accepted) throw new HttpError(403, 'consent_required');

    switch (pathname) {
      case '/api/me':
        only('GET', 'DELETE');
        if (isGet) return sendJson(res, 200, { user: me, team: { id: session.teamId, name: session.teamName }, consent: consentOf(session.userId) });
        store.deleteUser(session.userId);
        res.writeHead(204, { 'Set-Cookie': cookieHeader('', 0), 'Cache-Control': 'no-store' });
        res.end();
        return;

      case '/api/consent': {
        only('POST');
        const { version } = parse(consentBody, await readJsonBody(req));
        // Le joueur ne peut accepter que la version courante (une notice périmée affichée par un vieil onglet est refusée).
        if (version !== NOTICE_VERSION) throw new HttpError(409, 'notice_version_mismatch');
        store.acceptConsent(session.userId, NOTICE_VERSION, nowIso);
        return sendJson(res, 200, { consent: consentOf(session.userId) });
      }

      case '/api/me/export':
        only('GET');
        return sendJson(
          res,
          200,
          {
            exportedAt: nowIso,
            user: me,
            team: { id: session.teamId, name: session.teamName },
            ...store.exportUser(session.userId),
          },
          { 'Content-Disposition': 'attachment; filename="interlude-export.json"' },
        );

      case '/api/results': {
        only('POST');
        const r = parse(resultBody, await readJsonBody(req));
        checkDateWindow(r.date);
        // Seuls les jeux chronométrés (Cadence, Sprint) ont un mode détendu.
        if (r.mode === 'relaxed' && !supportsRelaxed(r.gameId)) throw new HttpError(422, 'invalid_mode');
        // Rejeu : le premier résultat fait foi, sans rien vérifier ni modifier.
        if (store.hasResult(session.teamId, session.userId, r.gameId, r.date)) return sendJson(res, 200, { accepted: false });
        const startedAt = store.getStart(session.teamId, session.userId, r.gameId, r.date);
        if (startedAt === null) throw new HttpError(422, 'no_start');
        // Le temps du classement est mesuré par le serveur, jamais lu dans la requête.
        let elapsed = Math.max(0, now() - startedAt);
        let moves = r.moves;
        if (r.solved) {
          const v = verifySolution(r.gameId, r.date, r.solution, r.mode);
          if (!v) throw new HttpError(422, 'invalid_solution');
          if (elapsed < v.minMs) throw new HttpError(422, 'too_fast');
          elapsed += v.penaltyMs;
          moves = v.moves;
        }
        const accepted = store.submitResult(me, session.teamId, { ...r, mode: r.mode, timeMs: Math.min(MAX_TIME_MS, Math.round(elapsed)), moves }, nowIso);
        return sendJson(res, accepted ? 201 : 200, { accepted });
      }

      case '/api/leaderboard': {
        only('GET');
        const q = parse(leaderboardQuery, Object.fromEntries(url.searchParams));
        return sendJson(res, 200, store.leaderboard(session.teamId, q.game, q.date, session.circle));
      }

      case '/api/streaks': {
        only('GET');
        return sendJson(res, 200, computeStreaks(store.solvedDays(session.teamId, session.userId), dayKey(now())));
      }

      case '/api/season': {
        only('GET');
        const q = parse(seasonQuery, Object.fromEntries(url.searchParams));
        const current = monthOf(now());
        const month = q.month ?? current;
        // Pas de saison future.
        if (month > current) throw new HttpError(400, 'invalid_input');
        const standings = computeStandings(store.teamResults(session.teamId, month, session.circle), month).slice(0, 200);
        return sendJson(res, 200, {
          season: seasonInfo(month, now()),
          scoring: POINTS,
          standings,
          me: standings.find((s) => s.player.id === session.userId) ?? null,
        });
      }

      case '/api/badges': {
        only('GET');
        const q = parse(badgesQuery, Object.fromEntries(url.searchParams));
        const rows = store.teamResults(session.teamId, undefined, session.circle);
        const earned = computeTeamBadges(rows);
        const names = new Map<string, string>();
        for (const r of rows) names.set(r.userId, r.displayName);
        const member = (id: string): { player: Player; badges: unknown[] } => ({
          player: { id, displayName: names.get(id) ?? (id === session.userId ? session.displayName : 'Joueur') },
          badges: earned.get(id) ?? [],
        });
        return sendJson(res, 200, {
          definitions: BADGE_IDS,
          me: member(session.userId),
          team: q.scope === 'team' ? [...earned.keys()]
                .filter((id) => id !== session.userId)
                .map(member)
                .sort((a, b) => a.player.displayName.localeCompare(b.player.displayName, 'en') || (a.player.id < b.player.id ? -1 : 1)) : [],
        });
      }

      case '/api/feed':
        only('GET', 'POST');
        if (method === 'POST') {
          const { text } = parse(feedBody, await readJsonBody(req));
          store.addFeed(me, session.teamId, text, nowIso);
          return sendJson(res, 201, { ok: true });
        }
        return sendJson(res, 200, store.listFeed(session.teamId, session.circle));

      case '/api/challenges':
        only('GET', 'POST');
        if (method === 'POST') {
          const c = parse(challengeBody, await readJsonBody(req));
          checkDateWindow(c.date);
          // La cible est le résultat vérifié de l'auteur pour ce jeu et ce jour, jamais un score déclaré.
          const own = store.getResult(session.teamId, session.userId, c.gameId, c.date);
          if (!own?.solved) throw new HttpError(422, 'no_result');
          // Un résultat en mode détendu n'est pas classé : il ne peut pas servir de score à battre.
          if (own.relaxed) throw new HttpError(422, 'relaxed_result');
          const created = store.createChallenge(me, session.teamId, { gameId: c.gameId, date: c.date, ...(c.toName ? { toName: c.toName } : {}), target: { timeMs: own.timeMs, moves: own.moves } }, nowIso);
          return sendJson(res, 201, created);
        }
        {
          const q = parse(challengesQuery, Object.fromEntries(url.searchParams));
          const page = store.listChallenges(session.teamId, q.limit ?? CHALLENGE_PAGE_DEFAULT, q.cursor, session.circle);
          const last = page.items[page.items.length - 1];
          return sendJson(res, 200, { items: page.items, nextCursor: page.hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null });
        }

      case '/api/agents': {
        only('GET');
        const token = unseal(key, session.sealedToken, session.idHash);
        if (token === null) {
          store.deleteSession(session.idHash);
          throw new HttpError(401, 'session_expired');
        }
        const r = await orqea.agents(token);
        if (!r.ok) {
          if (r.reason === 'unauthorized') {
            store.deleteSession(session.idHash);
            throw new HttpError(401, 'session_expired');
          }
          throw new HttpError(502, r.reason === 'invalid' ? 'orqea_invalid_response' : 'orqea_unavailable');
        }
        return sendJson(res, 200, r.data);
      }
    }

    const start = /^\/api\/puzzles\/([^/]+)\/start$/.exec(pathname);
    if (start) {
      only('POST');
      const id = gameId.safeParse(start[1]);
      if (!id.success) throw new HttpError(404, 'not_found');
      const date = dayKey(now());
      const at = store.recordStart(session.teamId, session.userId, id.data, date, now());
      return sendJson(res, 200, { startedAt: new Date(at).toISOString(), date });
    }

    const cs = /^\/api\/challenges\/([^/]+)\/start$/.exec(pathname);
    if (cs) {
      only('POST');
      const id = parse(challengeId, cs[1]);
      const challenge = visibleChallenge(session, id);
      if (challenge.from.id === session.userId) throw new HttpError(403, 'own_challenge');
      if (challenge.status !== 'pending') throw new HttpError(409, 'already_answered');
      const at = store.recordChallengeStart(id, session.userId, now());
      return sendJson(res, 200, { startedAt: new Date(at).toISOString(), date: challenge.date });
    }

    const m = /^\/api\/challenges\/([^/]+)\/respond$/.exec(pathname);
    if (m) {
      only('POST');
      const id = parse(challengeId, m[1]);
      const resp = parse(respondBody, await readJsonBody(req));
      const challenge = visibleChallenge(session, id);
      if (challenge.from.id === session.userId) throw new HttpError(403, 'own_challenge');
      if (challenge.status !== 'pending') throw new HttpError(409, 'already_answered');
      let outcome: { timeMs: number; moves: number; solved: boolean };
      const own = store.getResult(session.teamId, session.userId, challenge.gameId, challenge.date);
      if (own && !own.relaxed) {
        // Puzzle déjà joué par ce joueur : son résultat vérifié (le premier fait foi) sert de réponse, le corps est ignoré.
        outcome = { timeMs: own.timeMs, moves: own.moves, solved: own.solved };
      } else {
        const startedAt = store.getChallengeStart(id, session.userId);
        if (startedAt === null) throw new HttpError(422, 'no_start');
        // Temps mesuré par le serveur ; solution rejouée ; coups dérivés du journal (comme /api/results).
        let elapsed = Math.max(0, now() - startedAt);
        let moves = resp.moves ?? 0;
        if (resp.solved) {
          const gid = gameId.parse(challenge.gameId);
          const v = verifySolution(gid, challenge.date, resp.solution);
          if (!v) throw new HttpError(422, 'invalid_solution');
          if (elapsed < v.minMs) throw new HttpError(422, 'too_fast');
          elapsed += v.penaltyMs;
          moves = v.moves;
        }
        outcome = { timeMs: Math.min(MAX_TIME_MS, Math.round(elapsed)), moves, solved: resp.solved };
      }
      const status = outcome.solved ? judge(outcome, challenge.target) : 'lost';
      if (!store.respondChallenge(session.teamId, id, me, outcome, status)) throw new HttpError(409, 'already_answered');
      return sendJson(res, 200, store.getChallenge(session.teamId, id));
    }

    throw new HttpError(404, 'not_found');
  }

  function sendText(req: IncomingMessage, res: ServerResponse, status: number, type: string, body: string, extra: Record<string, string> = {}): void {
    res.writeHead(status, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store', ...extra });
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  const gateCspValue = gateCsp(config.frameAncestors);
  function sendGatePage(req: IncomingMessage, res: ServerResponse, status: number, html: string): void {
    res.setHeader('Content-Security-Policy', gateCspValue);
    sendText(req, res, status, 'text/html; charset=utf-8', html);
  }

  const server = createServer((req, res) => {
    const started = req.url ?? '/';
    const rawPath = started.split('?')[0] ?? '/';
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-Robots-Tag', ROBOTS_TAG);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.on('finish', () => log(`${req.method ?? '?'} ${rawPath.slice(0, 200)} ${res.statusCode}`));

    void (async (): Promise<void> => {
      try {
        if (rawPath === '/health') {
          return sendJson(res, 200, { ok: true });
        }
        if (rawPath.startsWith('/api/')) {
          const wait = limiter.hit(clientIp(req), config.rateLimitPerMin, 'ip');
          if (wait !== null) throw new HttpError(429, 'rate_limited', { 'Retry-After': String(wait) });
          const url = new URL(started, 'http://interlude.local');
          return await handleApi(req, res, rawPath, url);
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          throw new HttpError(405, 'method_not_allowed', { Allow: 'GET, HEAD' });
        }
        if (rawPath === '/robots.txt') return sendText(req, res, 200, 'text/plain; charset=utf-8', ROBOTS_TXT);
        // Pages légales : toujours lisibles, depuis la même source que le front, sans fichier du build.
        const legal = findLegalByPath(rawPath);
        const lang = pickLang(new URLSearchParams(started.split('?')[1] ?? '').get('lang'), req.headers['accept-language']);
        if (legal) return sendGatePage(req, res, 200, renderLegal(legal, lang));
        // Sans session valide : rien du front ni des jeux, seulement l'écran « Interlude s'ouvre depuis Orqea ».
        if (!authenticate(req)) return sendGatePage(req, res, rawPath === '/' ? 200 : 401, renderGate(config.orqeaAppUrl, lang));
        await serveStatic(config.staticDir, rawPath, req, res);
      } catch (e) {
        if (res.headersSent) {
          res.destroy();
          return;
        }
        if (e instanceof HttpError) return sendJson(res, e.status, { error: e.code }, e.headers);
        log(`error ${e instanceof Error ? e.name : 'unknown'}`);
        sendJson(res, 500, { error: 'internal' });
      }
    })();
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;

  /** Dernier passage de la purge des comptes inactifs (au plus une fois par heure). */
  let lastInactivePurge = 0;
  const INACTIVE_PURGE_EVERY_MS = 3_600_000;

  /** Supprime les comptes inactifs par le même chemin que la suppression à la demande (`deleteUser`). */
  function purgeInactiveAccounts(): void {
    const t = now();
    if (config.inactivePurgeDays <= 0 || t - lastInactivePurge < INACTIVE_PURGE_EVERY_MS) return;
    const ids = store.inactiveUsers(t - config.inactivePurgeDays * DAY_MS, t);
    for (const id of ids) store.deleteUser(id);
    lastInactivePurge = t;
    if (ids.length > 0) log(`info purge_inactive_accounts count=${ids.length}`);
  }

  const sweeper = setInterval(() => {
    // Une erreur (p. ex. base verrouillée au-delà de busy_timeout) ne doit jamais arrêter le processus : on journalise et on réessaie au tour suivant.
    try {
      limiter.sweep();
      store.purgeExpiredSessions(now());
      store.purgeStartsBefore(dayKey(now() - (PAST_DAYS + 1) * DAY_MS));
      store.purgeOrphanChallengeStarts();
      purgeInactiveAccounts();
    } catch (e) {
      log(`error sweeper ${e instanceof Error ? e.name : 'unknown'} (nouvel essai dans 60 s)`);
    }
  }, 60_000);
  sweeper.unref();

  return {
    server,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(sweeper);
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
