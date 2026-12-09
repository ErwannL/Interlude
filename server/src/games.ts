/** Liste serveur des jeux acceptés (doit rester alignée sur src/games/index.ts). */
export const GAME_IDS = [
  'demo',
  'entracte',
  'pausa',
  'sidequest',
  'relais',
  'focus',
  'respire',
  'sprint',
  'cadence',
  'passerelles',
  'esquisse',
] as const;

export type GameId = (typeof GAME_IDS)[number];

export const MAX_TIME_MS = 24 * 3_600_000;
export const MAX_MOVES = 100_000;
export const MAX_TEXT = 280;
export const MAX_NAME = 24;
