/**
 * Saisons et badges (carte 261). Tout est calculé à la demande à partir des résultats déjà stockés :
 * aucune donnée nouvelle, aucune table. Fonctions pures, sans accès à la base.
 *
 * DÉCISIONS PROVISOIRES (Fable) :
 * - Saison = mois calendaire UTC, sur la date du puzzle (`results.date`) : un puzzle du 30 novembre joué le 1er décembre
 *   reste dans la saison de novembre. Le classement repart à zéro au changement de mois.
 * - Points par jeu et par jour, sur le classement du jour de l'équipe (les résultats détendus n'y figurent pas) :
 *   1er 10 pts, 2e 7 pts, 3e 5 pts, tout autre joueur ayant résolu 2 pts, partie non résolue 0 pt.
 * - Badges : séries de 7 et 30 jours, tous les jeux du jour résolus, premier de l'équipe (voir BADGES).
 */
import { GAME_IDS } from './games.js';
import { compareResults } from './ranking.js';

export interface ResultRow {
  userId: string;
  displayName: string;
  gameId: string;
  /** Jour du puzzle (YYYY-MM-DD, UTC). */
  date: string;
  timeMs: number;
  moves: number;
  solved: boolean;
  relaxed: boolean;
}

/** Barème d'un jeu et d'un jour : rang 1, 2, 3, puis tout autre joueur ayant résolu. */
export const POINTS = { first: 10, second: 7, third: 5, other: 2 } as const;

export const BADGE_IDS = ['streak-7', 'streak-30', 'all-games', 'first-of-team'] as const;
export type BadgeId = (typeof BADGE_IDS)[number];

/**
 * Définition précise de chaque badge (acquis tant que les résultats qui le fondent existent ; les résultats détendus
 * comptent pour les séries et pour « tous les jeux », jamais pour « premier de l'équipe »).
 */
export const BADGES: Readonly<Record<BadgeId, string>> = {
  'streak-7': '7 jours consécutifs (UTC) avec au moins un jeu résolu, mode détendu compris.',
  'streak-30': '30 jours consécutifs (UTC) avec au moins un jeu résolu, mode détendu compris.',
  'all-games': `Les ${GAME_IDS.length} jeux résolus le même jour, mode détendu compris.`,
  'first-of-team': 'Première place du classement du jour d’un jeu où au moins 2 membres de l’équipe ont résolu (hors mode détendu).',
};

export interface EarnedBadge {
  id: BadgeId;
  /** Jour (YYYY-MM-DD) où le badge a été obtenu pour la première fois. */
  earnedOn: string;
}

export interface Standing {
  rank: number;
  player: { id: string; displayName: string };
  points: number;
  /** Nombre de premières places (jeu x jour). */
  wins: number;
  /** Nombre de parties résolues et classées dans la saison. */
  solved: number;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY_MS = 86_400_000;
const GAMES: ReadonlySet<string> = new Set(GAME_IDS);

/** Jour YYYY-MM-DD réel du calendrier (refuse les dates de bruit et le 30 février). */
export function isDay(s: string): boolean {
  if (!DAY_RE.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
}

export const isMonth = (s: string): boolean => MONTH_RE.test(s);

/** Mois (YYYY-MM) d'un instant, en UTC. */
export const monthOf = (ms: number): string => new Date(ms).toISOString().slice(0, 7);

export interface SeasonInfo {
  /** YYYY-MM. */
  id: string;
  /** Premier et dernier jour de la saison (YYYY-MM-DD). */
  start: string;
  end: string;
  /** Jours restants après aujourd'hui (0 le dernier jour et pour une saison passée). */
  daysLeft: number;
  current: boolean;
}

/** Bornes de la saison `id` (YYYY-MM) et jours restants à l'instant `nowMs`. */
export function seasonInfo(id: string, nowMs: number): SeasonInfo {
  const [y, m] = id.split('-').map(Number) as [number, number];
  const start = Date.UTC(y, m - 1, 1);
  const nextStart = Date.UTC(y, m, 1);
  const last = nextStart - DAY_MS;
  const today = Math.floor(nowMs / DAY_MS) * DAY_MS;
  const current = nowMs >= start && nowMs < nextStart;
  return {
    id,
    start: new Date(start).toISOString().slice(0, 10),
    end: new Date(last).toISOString().slice(0, 10),
    daysLeft: current ? Math.round((last - today) / DAY_MS) : 0,
    current,
  };
}

/** Ordre du classement du jour : celui de l'écran (résolus, temps, coups, nom, identifiant). */
function compareRows(a: ResultRow, b: ResultRow): number {
  return (
    compareResults(a, b) ||
    a.displayName.localeCompare(b.displayName, 'en') ||
    (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0)
  );
}

/** Résultats classés (hors détendus, jeux connus, jours valides), regroupés par jeu et par jour, dans l'ordre du classement. */
function rankedGroups(rows: readonly ResultRow[]): Map<string, ResultRow[]> {
  const groups = new Map<string, ResultRow[]>();
  for (const r of rows) {
    if (r.relaxed || !GAMES.has(r.gameId) || !isDay(r.date)) continue;
    const k = `${r.date}|${r.gameId}`;
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  for (const g of groups.values()) g.sort(compareRows);
  return groups;
}

/**
 * Classement cumulé de la saison. `rows` : résultats de l'équipe dont la date est dans la saison (le filtre de dates
 * est refait ici). Égalité de points : plus de premières places, puis plus de parties résolues ; rang partagé si tout est égal.
 */
export function computeStandings(rows: readonly ResultRow[], month: string): Standing[] {
  const inSeason = rows.filter((r) => isDay(r.date) && r.date.startsWith(`${month}-`));
  const acc = new Map<string, Standing>();
  for (const group of rankedGroups(inSeason).values()) {
    group.forEach((r, i) => {
      if (!r.solved) return;
      const s = acc.get(r.userId) ?? { rank: 0, player: { id: r.userId, displayName: r.displayName }, points: 0, wins: 0, solved: 0 };
      s.points += i === 0 ? POINTS.first : i === 1 ? POINTS.second : i === 2 ? POINTS.third : POINTS.other;
      if (i === 0) s.wins += 1;
      s.solved += 1;
      acc.set(r.userId, s);
    });
  }
  const list = [...acc.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.wins - a.wins ||
      b.solved - a.solved ||
      a.player.displayName.localeCompare(b.player.displayName, 'en') ||
      (a.player.id < b.player.id ? -1 : a.player.id > b.player.id ? 1 : 0),
  );
  list.forEach((s, i) => {
    const p = list[i - 1];
    s.rank = p && p.points === s.points && p.wins === s.wins && p.solved === s.solved ? p.rank : i + 1;
  });
  return list;
}

const dayNum = (d: string): number => Math.floor(Date.parse(`${d}T00:00:00Z`) / DAY_MS);

/** Premier jour où une série de `n` jours consécutifs est atteinte (`days` : jours distincts triés), ou null. */
export function streakReachedOn(days: readonly string[], n: number): string | null {
  let run = 0;
  let prev = Number.NaN;
  for (const d of days) {
    const x = dayNum(d);
    run = x === prev + 1 ? run + 1 : 1;
    prev = x;
    if (run >= n) return d;
  }
  return null;
}

/** Badges de chaque joueur de l'équipe, à partir de tous les résultats de l'équipe. Seuls les joueurs avec un badge figurent dans la table. */
export function computeTeamBadges(rows: readonly ResultRow[]): Map<string, EarnedBadge[]> {
  // Jours résolus (détendus compris) et jeux résolus par jour, par joueur.
  const perUser = new Map<string, Map<string, Set<string>>>();
  for (const r of rows) {
    if (!r.solved || !GAMES.has(r.gameId) || !isDay(r.date)) continue;
    const days = perUser.get(r.userId) ?? new Map<string, Set<string>>();
    const games = days.get(r.date) ?? new Set<string>();
    games.add(r.gameId);
    days.set(r.date, games);
    perUser.set(r.userId, days);
  }
  // Premier jour où le joueur est 1er d'un classement du jour d'au moins 2 joueurs ayant résolu.
  const firstOn = new Map<string, string>();
  for (const group of rankedGroups(rows).values()) {
    const [top, second] = group;
    if (!top || !second || !top.solved || !second.solved) continue;
    const known = firstOn.get(top.userId);
    if (known === undefined || top.date < known) firstOn.set(top.userId, top.date);
  }

  const out = new Map<string, EarnedBadge[]>();
  const users = new Set([...perUser.keys(), ...firstOn.keys()]);
  for (const u of users) {
    const days = perUser.get(u) ?? new Map<string, Set<string>>();
    const sorted = [...days.keys()].sort();
    const earned: EarnedBadge[] = [];
    const s7 = streakReachedOn(sorted, 7);
    if (s7) earned.push({ id: 'streak-7', earnedOn: s7 });
    const s30 = streakReachedOn(sorted, 30);
    if (s30) earned.push({ id: 'streak-30', earnedOn: s30 });
    const all = sorted.find((d) => (days.get(d)?.size ?? 0) >= GAME_IDS.length);
    if (all) earned.push({ id: 'all-games', earnedOn: all });
    const first = firstOn.get(u);
    if (first) earned.push({ id: 'first-of-team', earnedOn: first });
    if (earned.length > 0) out.set(u, earned);
  }
  return out;
}
