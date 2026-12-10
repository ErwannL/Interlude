/**
 * Client de l'API du serveur Interlude (même origine, cookie de session HttpOnly).
 * Toute réponse est validée avec zod : une réponse hors schéma est une erreur, jamais une donnée.
 */
import { z } from 'zod';
import { timeoutSignal } from '../core/compat';

const id = z.string().min(1).max(200);
const name = z.string().min(1).max(200);
const player = z.object({ id, displayName: name });
const timeMs = z.number().int().min(0);
const moves = z.number().int().min(0);

/** Acceptation de la notice d'information : `accepted` est faux tant que la version courante n'est pas acceptée. */
export const consentSchema = z.object({ version: z.number().int().min(1), accepted: z.boolean() });

export const meSchema = z.object({
  user: player,
  team: z.object({ id, name }),
  consent: consentSchema,
});

export const entrySchema = z.object({ player, timeMs, moves, solved: z.boolean() });
export const leaderboardSchema = z.array(entrySchema).max(500);
export const streaksSchema = z.object({ current: z.number().int().min(0), best: z.number().int().min(0) });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const badgeId = z.enum(['streak-7', 'streak-30', 'all-games', 'first-of-team']);
const earnedBadge = z.object({ id: badgeId, earnedOn: day });
const badgeMember = z.object({ player, badges: z.array(earnedBadge).max(8) });
/** Saison (mois UTC) : bornes, jours restants, barème et classement cumulé de l'équipe. */
export const seasonSchema = z.object({
  season: z.object({ id: z.string().regex(/^\d{4}-\d{2}$/), start: day, end: day, daysLeft: z.number().int().min(0).max(31), current: z.boolean() }),
  scoring: z.object({ first: z.number().int(), second: z.number().int(), third: z.number().int(), other: z.number().int() }),
  standings: z
    .array(z.object({ rank: z.number().int().min(1), player, points: z.number().int().min(0), wins: z.number().int().min(0), solved: z.number().int().min(0) }))
    .max(200),
  me: z.object({ rank: z.number().int().min(1), points: z.number().int().min(0) }).passthrough().nullable(),
});
export const badgesSchema = z.object({ definitions: z.array(badgeId).max(8), me: badgeMember, team: z.array(badgeMember).max(200) });
export const feedSchema = z.array(z.object({ at: z.string().max(40), player, text: z.string().max(2000) })).max(200);
export const challengeSchema = z.object({
  id,
  gameId: z.string().min(1).max(64),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  from: player,
  toName: z.string().max(200).optional(),
  target: z.object({ timeMs, moves }),
  createdAt: z.string().max(40),
  status: z.enum(['pending', 'won', 'lost', 'draw']),
  response: z.object({ timeMs, moves, solved: z.boolean() }).optional(),
});
export const challengesSchema = z.array(challengeSchema).max(500);
export const challengePageSchema = z.object({
  items: z.array(challengeSchema).max(50),
  nextCursor: z.string().min(1).max(300).nullable(),
});
export const puzzleStartSchema = z.object({ startedAt: z.string().max(40), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
export const resultAckSchema = z.object({ accepted: z.boolean() });
export const agentsSchema = z.object({
  tasks: z.array(z.object({ id, title: z.string().min(1).max(300), progress: z.number().min(0).max(1) })).max(50),
  done: z.array(z.object({ taskId: id, title: z.string().min(1).max(300), at: z.string().max(40) })).max(50),
});

export type Me = z.infer<typeof meSchema>;
export type AgentsSnapshot = z.infer<typeof agentsSchema>;

/** Erreur d'appel : `status` 0 pour un échec réseau, délai dépassé ou réponse hors schéma. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`api:${status}:${code}`);
  }
}

export interface ApiClientOptions {
  fetch?: typeof fetch;
  /** Appelé sur un 401 d'une route authentifiée (session absente, expirée ou révoquée). */
  onUnauthorized?: () => void;
  /** Appelé sur un 403 `consent_required` (notice d'information non acceptée ou nouvelle version). */
  onConsentRequired?: () => void;
  timeoutMs?: number;
}

interface RequestOptions {
  body?: unknown;
  /** Faux pour POST /api/session : un 401 n'y signifie pas « session perdue ». */
  authenticated?: boolean;
}

export class ApiClient {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly opts: ApiClientOptions = {}) {
    this.fetchImpl = opts.fetch ?? ((input, init) => fetch(input, init));
    this.timeoutMs = opts.timeoutMs ?? 10_000;
  }

  private async send(method: string, path: string, o: RequestOptions): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const init: RequestInit = { method, headers, credentials: 'same-origin', cache: 'no-store' };
    if (method !== 'GET') headers['X-Interlude'] = '1';
    if (o.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(o.body);
    }
    let res: Response;
    try {
      res = await this.fetchImpl(path, { ...init, signal: timeoutSignal(this.timeoutMs) });
    } catch {
      throw new ApiError(0, 'network');
    }
    if (!res.ok) {
      if (res.status === 401 && o.authenticated !== false) this.opts.onUnauthorized?.();
      let code = 'http';
      try {
        const j = z.object({ error: z.string().max(64) }).safeParse(await res.json());
        if (j.success) code = j.data.error;
      } catch {
        /* corps non JSON : on garde le code générique */
      }
      if (res.status === 403 && code === 'consent_required') this.opts.onConsentRequired?.();
      throw new ApiError(res.status, code);
    }
    return res;
  }

  async request<T>(method: string, path: string, schema: z.ZodType<T>, o: RequestOptions = {}): Promise<T> {
    const res = await this.send(method, path, o);
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new ApiError(0, 'invalid_response');
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new ApiError(0, 'invalid_response');
    return parsed.data;
  }

  /** Appel dont seul le succès compte (réponse 204 ou corps ignoré). */
  async requestVoid(method: string, path: string, o: RequestOptions = {}): Promise<void> {
    await this.send(method, path, o);
  }

  // --- Session -----------------------------------------------------------------

  /** Échange le jeton Orqea contre une session (cookie). Le jeton n'est envoyé que dans ce corps. */
  createSession(orqeaToken: string): Promise<Me> {
    return this.request('POST', '/api/session', meSchema, { body: { orqeaToken }, authenticated: false });
  }

  me(): Promise<Me> {
    return this.request('GET', '/api/me', meSchema, { authenticated: false });
  }

  logout(): Promise<void> {
    return this.requestVoid('DELETE', '/api/session', { authenticated: false });
  }

  // --- RGPD --------------------------------------------------------------------

  /** Enregistre l'acceptation de la notice d'information (version affichée). */
  acceptConsent(version: number): Promise<z.infer<typeof consentSchema>> {
    return this.request('POST', '/api/consent', z.object({ consent: consentSchema }), { body: { version } }).then((r) => r.consent);
  }

  exportData(): Promise<unknown> {
    return this.request('GET', '/api/me/export', z.unknown());
  }

  deleteAccount(): Promise<void> {
    return this.requestVoid('DELETE', '/api/me');
  }

  // --- Puzzle ------------------------------------------------------------------

  /** Enregistre le départ du puzzle du jour (idempotent : le premier départ fait foi). */
  startPuzzle(gameId: string): Promise<z.infer<typeof puzzleStartSchema>> {
    return this.request('POST', `/api/puzzles/${encodeURIComponent(gameId)}/start`, puzzleStartSchema);
  }

  /** Enregistre le départ de la partie d'un défi (idempotent : le premier départ fait foi). */
  startChallenge(id: string): Promise<z.infer<typeof puzzleStartSchema>> {
    return this.request('POST', `/api/challenges/${encodeURIComponent(id)}/start`, puzzleStartSchema);
  }

  // --- Agents ------------------------------------------------------------------

  agents(): Promise<AgentsSnapshot> {
    return this.request('GET', '/api/agents', agentsSchema);
  }
}
