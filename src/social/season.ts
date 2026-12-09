/** Saisons et badges : textes accessibles et logique d'affichage (sans DOM), testés à part. */

import type { BadgeId, BadgeMember, EarnedBadge, Season } from './backend';

export const BADGE_INFO: Readonly<Record<BadgeId, { label: string; hint: string }>> = {
  'streak-7': { label: 'Série de 7 jours', hint: 'Au moins un jeu résolu 7 jours de suite.' },
  'streak-30': { label: 'Série de 30 jours', hint: 'Au moins un jeu résolu 30 jours de suite.' },
  'all-games': { label: 'Tous les jeux du jour', hint: 'Les 10 jeux du jour résolus le même jour.' },
  'first-of-team': { label: 'Premier de l’équipe', hint: 'Première place du classement du jour d’un jeu résolu par au moins 2 membres.' },
};

export const BADGE_ORDER: readonly BadgeId[] = ['streak-7', 'streak-30', 'all-games', 'first-of-team'];

/** « décembre 2026 » depuis l'identifiant de saison (YYYY-MM), en UTC. */
export function monthName(id: string, locale = 'fr-FR'): string {
  const [y, m] = id.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function daysLeftText(daysLeft: number): string {
  if (daysLeft === 0) return 'dernier jour de la saison';
  return daysLeft === 1 ? '1 jour restant' : `${daysLeft} jours restants`;
}

export function seasonHeading(s: Season['season']): string {
  return `Saison de ${monthName(s.id)}, ${daysLeftText(s.daysLeft)}`;
}

export function scoringText(sc: Season['scoring']): string {
  return `Barème par jeu et par jour : 1er ${sc.first} pts, 2e ${sc.second} pts, 3e ${sc.third} pts, autres joueurs ayant résolu ${sc.other} pts. Le mode détendu n’est pas classé.`;
}

/** Badges obtenus dans `after` et absents de `before` : à annoncer. */
export function newBadges(before: readonly EarnedBadge[], after: readonly EarnedBadge[]): BadgeId[] {
  const had = new Set(before.map((b) => b.id));
  return after.filter((b) => !had.has(b.id)).map((b) => b.id);
}

export function newBadgesAnnouncement(ids: readonly BadgeId[]): string {
  if (ids.length === 0) return '';
  const names = ids.map((id) => BADGE_INFO[id].label).join(', ');
  return ids.length === 1 ? `Nouveau badge obtenu : ${names}.` : `Nouveaux badges obtenus : ${names}.`;
}

/** Libellé lisible par un lecteur d'écran : nom, état et date d'obtention. */
export function badgeLabel(id: BadgeId, earned: EarnedBadge | undefined): string {
  const info = BADGE_INFO[id];
  return earned ? `Badge ${info.label}, obtenu le ${earned.earnedOn}. ${info.hint}` : `Badge ${info.label}, pas encore obtenu. ${info.hint}`;
}

/** Badges d'un coéquipier, dans l'ordre fixe, sous forme de texte. */
export function memberBadgesText(m: BadgeMember): string {
  const ids = BADGE_ORDER.filter((id) => m.badges.some((b) => b.id === id));
  return ids.length === 0 ? 'aucun badge' : ids.map((id) => BADGE_INFO[id].label).join(', ');
}
