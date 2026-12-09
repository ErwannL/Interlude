/** Saisons (mois UTC) et badges : calcul pur, puis routes GET /api/season et GET /api/badges, export et suppression RGPD. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GAME_IDS } from '../src/games.js';
import { POINTS, computeStandings, computeTeamBadges, monthOf, seasonInfo, streakReachedOn, type ResultRow } from '../src/season.js';
import { startHarness, T0, type Harness } from './harness.js';

const row = (userId: string, gameId: string, date: string, timeMs: number, over: Partial<ResultRow> = {}): ResultRow => ({
  userId,
  displayName: userId.toUpperCase(),
  gameId,
  date,
  timeMs,
  moves: 10,
  solved: true,
  relaxed: false,
  ...over,
});
const dayOf = (start: string, i: number): string => new Date(Date.parse(`${start}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);

describe('saison : bornes en UTC', () => {
  it('mois courant, bornes et jours restants', () => {
    expect(seasonInfo('2026-12', Date.UTC(2026, 11, 9, 12))).toEqual({ id: '2026-12', start: '2026-12-01', end: '2026-12-31', daysLeft: 22, current: true });
    expect(seasonInfo('2026-12', Date.UTC(2026, 11, 31, 23, 59, 59)).daysLeft).toBe(0);
    expect(seasonInfo('2026-02', Date.UTC(2026, 1, 1)).end).toBe('2026-02-28');
    expect(seasonInfo('2028-02', Date.UTC(2028, 1, 1)).end).toBe('2028-02-29');
  });

  it('bascule exacte à minuit UTC', () => {
    expect(monthOf(Date.UTC(2026, 10, 30, 23, 59, 59, 999))).toBe('2026-11');
    expect(monthOf(Date.UTC(2026, 11, 1, 0, 0, 0, 0))).toBe('2026-12');
    expect(monthOf(Date.UTC(2026, 11, 31, 23, 59, 59))).toBe('2026-12');
    expect(monthOf(Date.UTC(2027, 0, 1))).toBe('2027-01');
  });

  it('une saison passée ou future n’est pas « courante » et n’a pas de jours restants', () => {
    const past = seasonInfo('2026-11', Date.UTC(2026, 11, 9));
    expect(past.current).toBe(false);
    expect(past.daysLeft).toBe(0);
    expect(seasonInfo('2027-01', Date.UTC(2026, 11, 9)).current).toBe(false);
  });
});

describe('saison : points', () => {
  const D = '2026-12-09';
  it('1er 10, 2e 7, 3e 5, autres 2 ; non résolu 0', () => {
    expect(POINTS).toEqual({ first: 10, second: 7, third: 5, other: 2 });
    const rows = [
      row('a', 'pausa', D, 1000),
      row('b', 'pausa', D, 2000),
      row('c', 'pausa', D, 3000),
      row('d', 'pausa', D, 4000),
      row('e', 'pausa', D, 5000),
      row('f', 'pausa', D, 100, { solved: false }),
    ];
    const s = computeStandings(rows, '2026-12');
    expect(s.map((x) => [x.player.id, x.points])).toEqual([['a', 10], ['b', 7], ['c', 5], ['d', 2], ['e', 2]]);
    expect(s.find((x) => x.player.id === 'f')).toBeUndefined();
  });

  it('cumul sur plusieurs jeux et jours, départage par premières places puis parties résolues, rang partagé si égalité parfaite', () => {
    const rows = [
      // a : 1er pausa jour 1 (10) ; b : 2e (7)
      row('a', 'pausa', '2026-12-01', 1000),
      row('b', 'pausa', '2026-12-01', 2000),
      // b : 1er focus (10) ; a : 2e (7) -> 17 chacun, 1 victoire chacun, 2 parties : égalité parfaite
      row('b', 'focus', '2026-12-02', 1000),
      row('a', 'focus', '2026-12-02', 2000),
      // c seul dans relais : 1er avec 10 points
      row('c', 'relais', '2026-12-03', 1000),
    ];
    const s = computeStandings(rows, '2026-12');
    expect(s.map((x) => [x.player.id, x.points, x.rank])).toEqual([['a', 17, 1], ['b', 17, 1], ['c', 10, 3]]);
    // Plus de victoires l'emporte à points égaux : d (5+5 = 10 en 3e place x2, 0 victoire) contre c (10, 1 victoire).
    const rows2 = [
      row('x', 'pausa', '2026-12-01', 1), row('y', 'pausa', '2026-12-01', 2), row('d', 'pausa', '2026-12-01', 3),
      row('x2', 'focus', '2026-12-01', 1), row('y2', 'focus', '2026-12-01', 2), row('d', 'focus', '2026-12-01', 3),
      row('c', 'relais', '2026-12-01', 1),
    ];
    const s2 = computeStandings(rows2, '2026-12');
    const pos = (id: string): number => s2.findIndex((x) => x.player.id === id);
    expect(s2.find((x) => x.player.id === 'd')?.points).toBe(10);
    expect(s2.find((x) => x.player.id === 'c')?.points).toBe(10);
    expect(pos('c')).toBeLessThan(pos('d'));
  });

  it('les résultats détendus sont exclus des points et du rang des autres', () => {
    const rows = [row('a', 'cadence', D, 100, { relaxed: true }), row('b', 'cadence', D, 9000), row('c', 'cadence', D, 9500)];
    const s = computeStandings(rows, '2026-12');
    expect(s.map((x) => [x.player.id, x.points])).toEqual([['b', 10], ['c', 7]]);
  });

  it('seul le mois demandé compte (frontière de mois sur la date du puzzle) ; dates et jeux de bruit ignorés', () => {
    const rows = [
      row('a', 'pausa', '2026-11-30', 1000),
      row('a', 'pausa', '2026-12-01', 1000),
      row('a', 'pausa', '2027-01-01', 1000),
      row('a', 'inconnu', '2026-12-01', 1000),
      row('a', 'pausa', 'M0:results.date', 1000),
    ];
    expect(computeStandings(rows, '2026-11').map((x) => x.points)).toEqual([10]);
    expect(computeStandings(rows, '2026-12').map((x) => x.points)).toEqual([10]);
    expect(computeStandings(rows, '2027-01').map((x) => x.points)).toEqual([10]);
    expect(computeStandings(rows, '2026-10')).toEqual([]);
  });
});

describe('badges : calcul', () => {
  const ids = (m: Map<string, { id: string }[]>, u: string): string[] => (m.get(u) ?? []).map((b) => b.id);

  it('série de 7 et de 30 jours (jour d’obtention), détendu compris, rupture d’un jour', () => {
    const run = (n: number, relaxed = false): ResultRow[] => Array.from({ length: n }, (_, i) => row('a', 'cadence', dayOf('2026-10-01', i), 1000, { relaxed }));
    expect(ids(computeTeamBadges(run(6)), 'a')).toEqual([]);
    const b7 = computeTeamBadges(run(7)).get('a');
    expect(b7).toEqual([{ id: 'streak-7', earnedOn: '2026-10-07' }]);
    // Les jours détendus comptent pour la série.
    expect(ids(computeTeamBadges(run(7, true)), 'a')).toEqual(['streak-7']);
    const b30 = computeTeamBadges(run(30)).get('a');
    expect(b30).toEqual([{ id: 'streak-7', earnedOn: '2026-10-07' }, { id: 'streak-30', earnedOn: '2026-10-30' }]);
    // Un jour manquant casse la série.
    const broken = run(7).filter((_, i) => i !== 3);
    expect(ids(computeTeamBadges(broken), 'a')).toEqual([]);
    // Un jeu non résolu ne compte pas.
    expect(ids(computeTeamBadges(run(7).map((r) => ({ ...r, solved: false }))), 'a')).toEqual([]);
  });

  it('streakReachedOn : passage de fin de mois et d’année', () => {
    expect(streakReachedOn(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'], 7)).toBe('2027-01-04');
    expect(streakReachedOn([], 7)).toBeNull();
  });

  it('tous les jeux du jour résolus (détendu compris), mais pas 9 sur 10 ni un jeu raté', () => {
    const all = GAME_IDS.map((g) => row('a', g, '2026-12-05', 1000));
    expect(computeTeamBadges(all).get('a')).toEqual([{ id: 'all-games', earnedOn: '2026-12-05' }]);
    expect(ids(computeTeamBadges(all.slice(1)), 'a')).not.toContain('all-games');
    expect(ids(computeTeamBadges(all.map((r, i) => (i === 0 ? { ...r, solved: false } : r))), 'a')).not.toContain('all-games');
    // Jeux répartis sur deux jours : non.
    expect(ids(computeTeamBadges(all.map((r, i) => (i < 5 ? r : { ...r, date: '2026-12-06' }))), 'a')).not.toContain('all-games');
    // Détendu compris.
    expect(ids(computeTeamBadges(all.map((r) => ({ ...r, relaxed: true }))), 'a')).toContain('all-games');
  });

  it('premier de l’équipe : 1er d’un classement du jour avec au moins 2 joueurs ayant résolu, hors détendu', () => {
    const D = '2026-12-05';
    // Seul : pas de badge.
    expect(computeTeamBadges([row('a', 'pausa', D, 1)]).size).toBe(0);
    // Deux joueurs : le plus rapide l'obtient, pas l'autre.
    const two = computeTeamBadges([row('a', 'pausa', D, 1), row('b', 'pausa', D, 2)]);
    expect(two.get('a')).toEqual([{ id: 'first-of-team', earnedOn: D }]);
    expect(two.has('b')).toBe(false);
    // Le second a raté : un seul joueur a résolu, pas de badge.
    expect(computeTeamBadges([row('a', 'pausa', D, 1), row('b', 'pausa', D, 2, { solved: false })]).size).toBe(0);
    // Un résultat détendu ne classe pas et n'est pas compté : a seul classé, pas de badge.
    expect(computeTeamBadges([row('a', 'cadence', D, 1), row('b', 'cadence', D, 0, { relaxed: true })]).size).toBe(0);
    // Meilleur temps détendu ignoré : c reste 1er devant a.
    const m = computeTeamBadges([row('a', 'cadence', D, 5), row('b', 'cadence', D, 1, { relaxed: true }), row('c', 'cadence', D, 3)]);
    expect([...m.keys()]).toEqual(['c']);
  });
});

describe('API saisons et badges', () => {
  let h: Harness;
  let alice: string;
  let bob: string;
  let carol: string;
  const A = { id: 'u-alice', displayName: 'Alice' };
  const B = { id: 'u-bob', displayName: 'Bob' };
  const C = { id: 'u-carol', displayName: 'Carol' };
  const seed = (u: typeof A, team: string, game: string, date: string, timeMs: number, mode?: 'relaxed'): void => {
    h.store.submitResult(u, team, { gameId: game, date, timeMs, moves: 5, solved: true, ...(mode ? { mode } : {}) }, new Date(T0).toISOString());
  };

  beforeAll(async () => {
    h = await startHarness();
    alice = await h.login('tok-alice');
    bob = await h.login('tok-bob');
    carol = await h.login('tok-carol');
    h.orqea.addUser('tok-dave', { user: { id: 'u-dave', displayName: 'Dave' }, board: { id: 'b1', name: 'Équipe 1' } });
    // Équipe b1 : décembre et novembre ; équipe b2 : Carol seule.
    seed(A, 'b1', 'pausa', '2026-12-09', 1000);
    seed(B, 'b1', 'pausa', '2026-12-09', 2000);
    seed(A, 'b1', 'cadence', '2026-12-08', 500, 'relaxed');
    seed(B, 'b1', 'cadence', '2026-12-08', 9000);
    seed(B, 'b1', 'pausa', '2026-11-30', 1000);
    seed(C, 'b2', 'pausa', '2026-12-09', 1);
  });
  afterAll(async () => {
    await h.close();
  });

  it('GET /api/season : mois courant, barème, classement de l’équipe seulement', async () => {
    const r = await h.req('GET', '/api/season', { cookie: alice });
    expect(r.status).toBe(200);
    const b = r.body as { season: unknown; scoring: unknown; standings: { player: { id: string }; points: number; rank: number }[]; me: { points: number } | null };
    expect(b.season).toEqual({ id: '2026-12', start: '2026-12-01', end: '2026-12-31', daysLeft: 22, current: true });
    expect(b.scoring).toEqual(POINTS);
    // pausa : Alice 10, Bob 7 ; cadence : Bob seul classé (10) ; Alice détendue exclue.
    expect(b.standings.map((s) => [s.player.id, s.points, s.rank])).toEqual([['u-bob', 17, 1], ['u-alice', 10, 2]]);
    expect(b.me?.points).toBe(10);
    expect(JSON.stringify(b)).not.toContain('Carol');
  });

  it('reset au changement de mois : la saison de novembre est à part, celle de décembre repart de zéro', async () => {
    const nov = (await h.req('GET', '/api/season?month=2026-11', { cookie: alice })).body as { season: { current: boolean; daysLeft: number }; standings: { player: { id: string }; points: number }[] };
    expect(nov.season.current).toBe(false);
    expect(nov.season.daysLeft).toBe(0);
    expect(nov.standings.map((s) => [s.player.id, s.points])).toEqual([['u-bob', 10]]);
    // Bascule du 31 décembre au 1er janvier : la saison courante devient janvier, vide.
    h.clock.t = Date.UTC(2027, 0, 1, 0, 0, 0);
    try {
      // Les sessions de 12 h ont expiré : nouvelle connexion à la nouvelle date.
      alice = await h.login('tok-alice');
      const jan = (await h.req('GET', '/api/season', { cookie: alice })).body as { season: { id: string; daysLeft: number }; standings: unknown[]; me: unknown };
      expect(jan.season.id).toBe('2027-01');
      expect(jan.season.daysLeft).toBe(30);
      expect(jan.standings).toEqual([]);
      expect(jan.me).toBeNull();
      const dec = (await h.req('GET', '/api/season?month=2026-12', { cookie: alice })).body as { standings: unknown[] };
      expect(dec.standings).toHaveLength(2);
    } finally {
      h.clock.t = T0;
      alice = await h.login('tok-alice');
    }
  });

  it('paramètres validés : mois invalide ou futur refusé (400), inconnus ignorés', async () => {
    for (const q of ['month=2026-13', 'month=2026-1', 'month=abc', 'month=2027-01', 'month=2026-12-01', 'month=']) {
      expect((await h.req('GET', `/api/season?${q}`, { cookie: alice })).status, q).toBe(400);
    }
    expect((await h.req('GET', '/api/season?x=1&teamId=b2', { cookie: alice })).status).toBe(200);
    for (const q of ['scope=all', 'scope=', 'scope=ME']) {
      expect((await h.req('GET', `/api/badges?${q}`, { cookie: alice })).status, q).toBe(400);
    }
  });

  it('session et consentement exigés, méthodes limitées', async () => {
    for (const route of ['/api/season', '/api/badges']) {
      expect((await h.req('GET', route)).status).toBe(401);
      const noConsent = await h.login('tok-dave', { consent: false });
      expect((await h.req('GET', route, { cookie: noConsent })).status).toBe(403);
      expect((await h.req('POST', route, { cookie: alice, body: {} })).status).toBe(405);
    }
  });

  it('GET /api/badges : les miens, et ceux des coéquipiers avec scope=team, jamais d’une autre équipe', async () => {
    const mine = (await h.req('GET', '/api/badges', { cookie: alice })).body as {
      definitions: string[];
      me: { player: { id: string }; badges: { id: string; earnedOn: string }[] };
      team: unknown[];
    };
    expect(mine.definitions).toEqual(['streak-7', 'streak-30', 'all-games', 'first-of-team']);
    expect(mine.me.player.id).toBe('u-alice');
    expect(mine.me.badges).toEqual([{ id: 'first-of-team', earnedOn: '2026-12-09' }]);
    expect(mine.team).toEqual([]);

    const team = (await h.req('GET', '/api/badges?scope=team', { cookie: alice })).body as { team: { player: { id: string; displayName: string }; badges: { id: string }[] }[] };
    // Bob : 1er de cadence le 8 (Alice détendue ignorée, un seul classé : pas de badge) ; 1er sur pausa le 30 nov seul : non.
    expect(team.team).toEqual([]);
    // Carol (équipe 2) n'apparaît jamais.
    expect(JSON.stringify(team)).not.toContain('Carol');
    const carolView = (await h.req('GET', '/api/badges?scope=team', { cookie: carol })).body as { me: { badges: unknown[] }; team: unknown[] };
    expect(carolView.me.badges).toEqual([]);
    expect(carolView.team).toEqual([]);
  });

  it('scope=team liste les coéquipiers avec badge', async () => {
    const D = '2026-12-02';
    seed(B, 'b1', 'focus', D, 1);
    seed(A, 'b1', 'focus', D, 2);
    const view = (await h.req('GET', '/api/badges?scope=team', { cookie: alice })).body as { team: { player: { id: string }; badges: { id: string }[] }[] };
    expect(view.team.map((m) => [m.player.id, m.badges.map((b) => b.id)])).toEqual([['u-bob', ['first-of-team']]]);
  });

  it('export RGPD : badges et saisons du joueur, sans donnée d’autrui ; la suppression efface tout', async () => {
    const exp = (await h.req('GET', '/api/me/export', { cookie: alice })).body as { badges: { teamId: string; id: string }[]; seasons: { teamId: string; month: string; points: number; rank: number }[] };
    expect(exp.badges.map((b) => [b.teamId, b.id])).toEqual([['b1', 'first-of-team']]);
    expect(exp.seasons.map((s) => [s.month, s.points, s.rank])).toEqual([['2026-12', 17, 2]]);
    expect(JSON.stringify(exp.seasons)).not.toContain('Bob');
    expect((await h.req('DELETE', '/api/me', { cookie: alice })).status).toBe(204);
    expect(h.store.exportUser('u-alice')).toMatchObject({ badges: [], seasons: [], results: [] });
    const after = (await h.req('GET', '/api/season', { cookie: bob })).body as { standings: { player: { id: string } }[] };
    expect(after.standings.map((s) => s.player.id)).toEqual(['u-bob']);
  });
});
