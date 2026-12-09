/** Saisons et badges : textes accessibles et logique d'affichage (sans DOM), testés à part. */

import { localeOf, t, tn } from '../i18n';
import type { BadgeId, BadgeMember, EarnedBadge, Season } from './backend';

/** Nom et description d'un badge, lus dans la langue courante à chaque accès. */
function badgeInfoFor(id: BadgeId): { readonly label: string; readonly hint: string } {
  return {
    get label() {
      return t(`badge.${id}`);
    },
    get hint() {
      return t(`badge.${id}.hint`);
    },
  };
}

export const BADGE_INFO: Readonly<Record<BadgeId, { readonly label: string; readonly hint: string }>> = {
  'streak-7': badgeInfoFor('streak-7'),
  'streak-30': badgeInfoFor('streak-30'),
  'all-games': badgeInfoFor('all-games'),
  'first-of-team': badgeInfoFor('first-of-team'),
};

export const BADGE_ORDER: readonly BadgeId[] = ['streak-7', 'streak-30', 'all-games', 'first-of-team'];

/** « décembre 2026 » depuis l'identifiant de saison (YYYY-MM), en UTC. */
export function monthName(id: string, locale: string = localeOf()): string {
  const [y, m] = id.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function daysLeftText(daysLeft: number): string {
  if (daysLeft === 0) return t('season.lastDay');
  return tn('season.daysLeft', daysLeft);
}

export function seasonHeading(s: Season['season']): string {
  return t('season.heading', { month: monthName(s.id), left: daysLeftText(s.daysLeft) });
}

export function scoringText(sc: Season['scoring']): string {
  return t('season.scoring', { first: sc.first, second: sc.second, third: sc.third, other: sc.other });
}

/** Badges obtenus dans `after` et absents de `before` : à annoncer. */
export function newBadges(before: readonly EarnedBadge[], after: readonly EarnedBadge[]): BadgeId[] {
  const had = new Set(before.map((b) => b.id));
  return after.filter((b) => !had.has(b.id)).map((b) => b.id);
}

export function newBadgesAnnouncement(ids: readonly BadgeId[]): string {
  if (ids.length === 0) return '';
  const names = ids.map((id) => BADGE_INFO[id].label).join(', ');
  return tn('badge.new', ids.length, { names });
}

/** Libellé lisible par un lecteur d'écran : nom, état et date d'obtention. */
export function badgeLabel(id: BadgeId, earned: EarnedBadge | undefined): string {
  const info = BADGE_INFO[id];
  return earned ? t('badge.earned', { label: info.label, date: earned.earnedOn, hint: info.hint }) : t('badge.locked', { label: info.label, hint: info.hint });
}

/** Badges d'un coéquipier, dans l'ordre fixe, sous forme de texte. */
export function memberBadgesText(m: BadgeMember): string {
  const ids = BADGE_ORDER.filter((id) => m.badges.some((b) => b.id === id));
  return ids.length === 0 ? t('badge.none') : ids.map((id) => BADGE_INFO[id].label).join(', ');
}
