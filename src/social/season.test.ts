import { describe, expect, it } from 'vitest';
import { BADGE_INFO, BADGE_ORDER, badgeLabel, daysLeftText, memberBadgesText, monthName, newBadges, newBadgesAnnouncement, scoringText, seasonHeading } from './season';

describe('saison : textes', () => {
  it('nom du mois en français, en UTC', () => {
    expect(monthName('2026-12')).toBe('décembre 2026');
    expect(monthName('2027-01')).toBe('janvier 2027');
  });

  it('jours restants : pluriel et dernier jour', () => {
    expect(daysLeftText(22)).toBe('22 jours restants');
    expect(daysLeftText(1)).toBe('1 jour restant');
    expect(daysLeftText(0)).toBe('dernier jour de la saison');
    expect(seasonHeading({ id: '2026-12', start: '2026-12-01', end: '2026-12-31', daysLeft: 22, current: true })).toBe('Saison de décembre 2026, 22 jours restants');
  });

  it('le barème annoncé est celui du serveur', () => {
    const t = scoringText({ first: 10, second: 7, third: 5, other: 2 });
    expect(t).toContain('1er 10 pts');
    expect(t).toContain('3e 5 pts');
    expect(t).toContain('2 pts');
    expect(t).toContain('détendu');
  });
});

describe('badges : annonce et libellés', () => {
  it('n’annonce que les badges nouvellement obtenus', () => {
    const before = [{ id: 'streak-7' as const, earnedOn: '2026-12-01' }];
    const after = [...before, { id: 'all-games' as const, earnedOn: '2026-12-09' }];
    expect(newBadges(before, after)).toEqual(['all-games']);
    expect(newBadges(after, after)).toEqual([]);
    expect(newBadgesAnnouncement(['all-games'])).toBe('Nouveau badge obtenu : Tous les jeux du jour.');
    expect(newBadgesAnnouncement(['all-games', 'first-of-team'])).toBe('Nouveaux badges obtenus : Tous les jeux du jour, Premier de l’équipe.');
    expect(newBadgesAnnouncement([])).toBe('');
  });

  it('libellé accessible : état et date', () => {
    expect(badgeLabel('streak-7', { id: 'streak-7', earnedOn: '2026-12-07' })).toContain('obtenu le 2026-12-07');
    expect(badgeLabel('streak-30', undefined)).toContain('pas encore obtenu');
  });

  it('chaque badge a un nom et une aide, texte d’un coéquipier', () => {
    for (const id of BADGE_ORDER) {
      expect(BADGE_INFO[id].label.length).toBeGreaterThan(3);
      expect(BADGE_INFO[id].hint.length).toBeGreaterThan(10);
    }
    const p = { id: 'u', displayName: 'U' };
    expect(memberBadgesText({ player: p, badges: [] })).toBe('aucun badge');
    expect(memberBadgesText({ player: p, badges: [{ id: 'first-of-team', earnedOn: '2026-12-01' }, { id: 'streak-7', earnedOn: '2026-12-01' }] })).toBe('Série de 7 jours, Premier de l’équipe');
  });
});
