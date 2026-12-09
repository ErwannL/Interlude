/**
 * Mode de jeu : « normal » (classé) ou « détendu » (WCAG 2.2.1, réglage du délai). Le mode détendu supprime la
 * pression du temps pour Cadence (fenêtres plus larges, rythme ralenti) et Sprint (aucune pénalité). Un résultat
 * détendu n'est jamais classé (le serveur le marque et l'exclut du classement) mais compte pour les séries.
 */

export const PLAY_MODES = ['normal', 'relaxed'] as const;
export type PlayMode = (typeof PLAY_MODES)[number];

/** Jeux qui proposent le mode détendu : les épreuves chronométrées. */
export const RELAXED_GAMES: readonly string[] = ['cadence', 'sprint'];

export function supportsRelaxed(gameId: string): boolean {
  return RELAXED_GAMES.includes(gameId);
}

export function isPlayMode(v: unknown): v is PlayMode {
  return v === 'normal' || v === 'relaxed';
}

export const RELAXED_EXPLANATION =
  'Mode détendu : pas de pression du temps (Cadence : rythme ralenti et fenêtres plus larges ; Sprint : aucune pénalité). Le résultat n’est pas classé, mais il compte pour votre série de jours.';
