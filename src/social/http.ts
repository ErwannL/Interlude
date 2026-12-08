/** Adaptateur HTTP du TeamBackend : classement, séries, fil et défis portés par le serveur Interlude. */

import {
  type ApiClient,
  challengeSchema,
  challengesSchema,
  feedSchema,
  leaderboardSchema,
  resultAckSchema,
  streaksSchema,
} from '../orqea/client';
import type {
  Challenge,
  ChallengeInput,
  ChallengeResponse,
  Entry,
  FeedItem,
  ResultSubmission,
  Streaks,
  TeamBackend,
} from './backend';
import { awaitPuzzleStart } from '../orqea/puzzle-start';
import { cleanText, MAX_TEXT } from './validate';

export class HttpTeamBackend implements TeamBackend {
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

  listChallenges(): Promise<Challenge[]> {
    return this.api.request('GET', '/api/challenges', challengesSchema);
  }

  /**
   * Un défi reçu par lien existe déjà côté serveur (créé par son émetteur, même équipe) :
   * on le retrouve par son contenu. Un défi inconnu de l'équipe est refusé.
   */
  async receiveChallenge(c: ChallengeInput): Promise<Challenge> {
    const found = (await this.listChallenges()).find(
      (x) =>
        x.from.id === c.from.id &&
        x.gameId === c.gameId &&
        x.date === c.date &&
        x.target.timeMs === c.target.timeMs &&
        x.target.moves === c.target.moves,
    );
    if (!found) throw new RangeError('Défi introuvable dans cette équipe');
    return found;
  }

  respondChallenge(id: string, result: ChallengeResponse): Promise<Challenge> {
    return this.api.request('POST', `/api/challenges/${encodeURIComponent(id)}/respond`, challengeSchema, {
      body: { timeMs: Math.round(result.timeMs), moves: result.moves, solved: result.solved },
    });
  }

  listFeed(): Promise<FeedItem[]> {
    return this.api.request('GET', '/api/feed', feedSchema);
  }
}
