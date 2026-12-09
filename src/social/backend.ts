/** Contrat du backend d'équipe. Le backend réel viendra plus tard ; l'adaptateur local est dans local.ts. */

import type { PlayMode } from '../core/play-mode';

export interface Player {
  id: string;
  displayName: string;
}

export interface ResultSubmission {
  gameId: string;
  /** Jour du puzzle (YYYY-MM-DD). */
  date: string;
  timeMs: number;
  moves: number;
  solved: boolean;
  /** État final du jeu (tel qu'émis par `onState`) : le serveur le rejoue pour valider un résultat « résolu ». */
  solution?: unknown;
  /** Mode de jeu : un résultat détendu n'est pas classé (le serveur l'exclut du classement) mais compte pour les séries. */
  mode?: PlayMode;
  player: Player;
}

export interface Entry {
  player: Player;
  timeMs: number;
  moves: number;
  solved: boolean;
}

export interface Streaks {
  current: number;
  best: number;
}

export type BadgeId = 'streak-7' | 'streak-30' | 'all-games' | 'first-of-team';

export interface EarnedBadge {
  id: BadgeId;
  /** Jour d'obtention (YYYY-MM-DD). */
  earnedOn: string;
}

export interface BadgeMember {
  player: Player;
  badges: EarnedBadge[];
}

/** Mes badges et, avec `scope: 'team'`, ceux des coéquipiers. */
export interface Badges {
  me: BadgeMember;
  team: BadgeMember[];
}

export interface Standing {
  rank: number;
  player: Player;
  points: number;
  wins: number;
  solved: number;
}

export interface Season {
  season: { id: string; start: string; end: string; daysLeft: number; current: boolean };
  scoring: { first: number; second: number; third: number; other: number };
  standings: Standing[];
}

export interface FeedItem {
  /** Horodatage ISO. */
  at: string;
  player: Player;
  text: string;
}

/** Score à battre. */
export interface Score {
  timeMs: number;
  moves: number;
}

export interface ChallengeInput {
  gameId: string;
  /** Jour de la graine (YYYY-MM-DD). */
  date: string;
  from: Player;
  /** Pseudonyme du destinataire, facultatif. */
  toName?: string;
  target: Score;
}

export type ChallengeStatus = 'pending' | 'won' | 'lost' | 'draw';

export interface ChallengeResponse {
  timeMs: number;
  moves: number;
  solved: boolean;
  /** État final du jeu (tel qu'émis par `onState`), joint à l'envoi : le serveur le rejoue et mesure lui-même le temps. */
  solution?: unknown;
}

export interface Challenge extends ChallengeInput {
  id: string;
  createdAt: string;
  status: ChallengeStatus;
  /** Résultat du destinataire une fois joué. */
  response?: ChallengeResponse;
}

/** Page de défis (du plus récent au plus ancien) ; `nextCursor` opaque, null s'il n'y a plus rien. */
export interface ChallengePage {
  items: Challenge[];
  nextCursor: string | null;
}

export interface ChallengePageRequest {
  cursor?: string;
  /** 1 à 50, 20 par défaut. */
  limit?: number;
}

export const CHALLENGE_PAGE_DEFAULT = 20;
export const CHALLENGE_PAGE_MAX = 50;

export interface TeamBackend {
  submitResult(r: ResultSubmission): Promise<void>;
  getLeaderboard(gameId: string, date: string): Promise<Entry[]>;
  getStreaks(): Promise<Streaks>;
  /** Classement cumulé de la saison (mois UTC courant) de l'équipe. */
  getSeason(): Promise<Season>;
  getBadges(scope?: 'me' | 'team'): Promise<Badges>;
  /** Publie un texte dans l'espace d'équipe. */
  shareResult(text: string): Promise<void>;
  sendChallenge(c: ChallengeInput): Promise<Challenge>;
  listChallenges(page?: ChallengePageRequest): Promise<ChallengePage>;
  /** Enregistre un défi reçu par lien (le backend réel le retrouvera par son identifiant). */
  receiveChallenge(c: ChallengeInput): Promise<Challenge>;
  /** Signale le début de la partie d'un défi : le serveur mesure le temps à partir de là (sans effet en local). */
  startChallenge(id: string): Promise<void>;
  respondChallenge(id: string, result: ChallengeResponse): Promise<Challenge>;
  /** Fil de l'espace d'équipe, du plus récent au plus ancien. */
  listFeed(): Promise<FeedItem[]>;
}
