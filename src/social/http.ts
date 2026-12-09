/** Adaptateur HTTP du TeamBackend : classement, séries, fil et défis portés par le serveur Interlude. */

import {
  type ApiClient,
  challengeSchema,
  badgesSchema,
  challengePageSchema,
  feedSchema,
  leaderboardSchema,
  resultAckSchema,
  seasonSchema,
  streaksSchema,
} from '../orqea/client';
import type {
  Badges,
  Challenge,
  ChallengeInput,
  ChallengePage,
  ChallengePageRequest,
  ChallengeResponse,
  Entry,
  FeedItem,
  ResultSubmission,
  Season,
  Streaks,
  TeamBackend,
} from './backend';
import { CHALLENGE_PAGE_MAX } from './backend';
import { awaitPuzzleStart } from '../orqea/puzzle-start';
import { cleanText, MAX_TEXT } from './validate';

/** Garde-fou : un défi reçu par lien se cherche sur au plus 10 pages de 50. */
const MAX_LOOKUP_PAGES = 10;

export class HttpTeamBackend implements TeamBackend {
  private readonly starts = new Map<string, Promise<void>>();

  constructor(private readonly api: ApiClient) {}

  async submitResult(r: ResultSubmission): Promise<void> {
    // Le départ doit être enregistré avant le résultat : le serveur mesure lui-même le temps (timeMs n'est qu'indicatif).
    await awaitPuzzleStart(r.gameId);
    // Le joueur est celui de la session serveur : il n'est jamais envoyé par le navigateur.
    const body: Record<string, unknown> = {
      gameId: r.gameId,
      date: r.date,
      timeMs: Math.round(r.timeMs),
      moves: r.moves,
      solved: r.solved,
      mode: r.mode ?? 'normal',
    };
    if (r.solved && r.solution !== undefined) body['solution'] = r.solution;
    await this.api.request('POST', '/api/results', resultAckSchema, { body });
  }

  getLeaderboard(gameId: string, date: string): Promise<Entry[]> {
    const q = new URLSearchParams({ game: gameId, date });
    return this.api.request('GET', `/api/leaderboard?${q.toString()}`, leaderboardSchema);
  }

  getStreaks(): Promise<Streaks> {
    return this.api.request('GET', '/api/streaks', streaksSchema);
  }

  async getSeason(): Promise<Season> {
    const { season, scoring, standings } = await this.api.request('GET', '/api/season', seasonSchema);
    return { season, scoring, standings };
  }

  getBadges(scope: 'me' | 'team' = 'me'): Promise<Badges> {
    return this.api
      .request('GET', `/api/badges?scope=${scope}`, badgesSchema)
      .then(({ me, team }) => ({ me, team }));
  }

  async shareResult(text: string): Promise<void> {
    const clean = cleanText(text, MAX_TEXT);
    if (!clean) throw new RangeError('Texte vide');
    await this.api.requestVoid('POST', '/api/feed', { body: { text: clean } });
  }

  sendChallenge(c: ChallengeInput): Promise<Challenge> {
    const body: Record<string, unknown> = {
      gameId: c.gameId,
      date: c.date,
      target: { timeMs: Math.round(c.target.timeMs), moves: c.target.moves },
    };
    if (c.toName) body['toName'] = c.toName;
    return this.api.request('POST', '/api/challenges', challengeSchema, { body });
  }

  listChallenges(page: ChallengePageRequest = {}): Promise<ChallengePage> {
    const q = new URLSearchParams();
    if (page.cursor) q.set('cursor', page.cursor);
    if (page.limit !== undefined) q.set('limit', String(page.limit));
    const qs = q.toString();
    return this.api.request('GET', `/api/challenges${qs ? `?${qs}` : ''}`, challengePageSchema);
  }

  /**
   * Un défi reçu par lien existe déjà côté serveur (créé par son émetteur, même équipe) :
   * on le retrouve par son contenu. Un défi inconnu de l'équipe est refusé.
   */
  async receiveChallenge(c: ChallengeInput): Promise<Challenge> {
    const same = (x: Challenge): boolean =>
      x.from.id === c.from.id &&
      x.gameId === c.gameId &&
      x.date === c.date &&
      x.target.timeMs === c.target.timeMs &&
      x.target.moves === c.target.moves;
    let cursor: string | undefined;
    for (let i = 0; i < MAX_LOOKUP_PAGES; i++) {
      const page = await this.listChallenges({ limit: CHALLENGE_PAGE_MAX, ...(cursor ? { cursor } : {}) });
      const found = page.items.find(same);
      if (found) return found;
      if (page.nextCursor === null) break;
      cursor = page.nextCursor;
    }
    throw new RangeError('Défi introuvable dans cette équipe');
  }

  /** Départ du défi : demandé à l'ouverture de la partie ; la réponse attend qu'il soit enregistré. */
  startChallenge(id: string): Promise<void> {
    const request = this.api.startChallenge(id).then(
      () => undefined,
      () => {
        // Échec (réseau, session perdue) : la réponse sera refusée par le serveur, le verdict local reste valable.
        this.starts.delete(id);
      },
    );
    this.starts.set(id, request);
    return request;
  }

  async respondChallenge(id: string, result: ChallengeResponse): Promise<Challenge> {
    await this.starts.get(id);
    // Temps et coups du client sont indicatifs : le serveur mesure le temps et rejoue la solution.
    const body: Record<string, unknown> = { timeMs: Math.round(result.timeMs), moves: result.moves, solved: result.solved };
    if (result.solved && result.solution !== undefined) body['solution'] = result.solution;
    return this.api.request('POST', `/api/challenges/${encodeURIComponent(id)}/respond`, challengeSchema, { body });
  }

  listFeed(): Promise<FeedItem[]> {
    return this.api.request('GET', '/api/feed', feedSchema);
  }
}
