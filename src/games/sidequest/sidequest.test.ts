import { describe, expect, it } from 'vitest';
import { createRng, dailySeed } from '../../core/seed';
import { UNIQUENESS_DAYS, uniquenessDays } from '../../core/uniqueness-days';
import { sidequestGame } from './index';
import { BAND_LIMITS, BAND_NAMES, MAX_TRIES, bounds, feedback, wordsBetween } from './logic';
import { ACCEPTED, SOLUTIONS, isAccepted, normalize } from './words';

describe('feedback (température alphabétique)', () => {
  const S = [...SOLUTIONS].sort();

  it('trouvé : seul le mot caché', () => {
    expect(feedback('TABLE', 'TABLE')).toEqual({ found: true, dir: 0, band: 0 });
    expect(feedback('TABLES', 'TABLE').found).toBe(false);
  });

  it('direction : le mot caché vient avant ou après l’essai', () => {
    expect(feedback('ABORD', 'TABLE').dir).toBe(1);
    expect(feedback('ZESTE', 'TABLE').dir).toBe(-1);
  });

  it('voisins immédiats : brûlant, quel que soit le sens', () => {
    const i = Math.floor(S.length / 2);
    expect(feedback(S[i] as string, S[i + 1] as string)).toEqual({ found: false, dir: 1, band: 0 });
    expect(feedback(S[i + 1] as string, S[i] as string)).toEqual({ found: false, dir: -1, band: 0 });
    expect(wordsBetween(S[i] as string, S[i + 1] as string)).toBe(0);
    expect(wordsBetween(S[i] as string, S[i + 3] as string)).toBe(2);
  });

  it('la température se refroidit avec l’écart et suit les seuils', () => {
    const t = S.length - 1;
    const bands = S.map((g, i) => (i === t ? -1 : feedback(g, S[t] as string).band));
    // de proche en proche, la température ne refroidit jamais quand on se rapproche de la cible
    for (let i = 1; i < t; i++) expect(bands[i]).toBeLessThanOrEqual(bands[i - 1] as number);
    expect(bands[0]).toBe(4);
    expect(bands[t - 1]).toBe(0);
    for (const [k, limit] of BAND_LIMITS.entries()) {
      const g = S[t - limit - 1] as string; // `limit` mots à deviner entre g et la cible
      expect(wordsBetween(g, S[t] as string)).toBe(limit);
      expect(feedback(g, S[t] as string).band).toBe(k);
      expect(feedback(S[t - limit - 2] as string, S[t] as string).band).toBe(k + 1);
    }
    expect(BAND_NAMES).toHaveLength(5);
  });

  it('un mot accepté hors solutions est jugé par sa place dans l’alphabet', () => {
    const outsider = ACCEPTED.find((w) => !SOLUTIONS.includes(w) && w > 'M' && w < 'N') as string;
    expect(outsider).toBeDefined();
    const f = feedback(outsider, 'ZEBRE');
    expect(f.found).toBe(false);
    expect(f.dir).toBe(1);
  });

  it('bornes : plus proche essai avant et après', () => {
    expect(bounds([], 'MERCI')).toEqual({ after: null, before: null });
    expect(bounds(['ABORD', 'JOUER', 'ZESTE', 'PAUSE', 'NOBLE'], 'MERCI')).toEqual({ after: 'JOUER', before: 'NOBLE' });
    expect(bounds(['MERCI'], 'MERCI')).toEqual({ after: null, before: null });
  });
});

describe('listes de mots', () => {
  it('solutions : sans doublon, [A-Z]{5}, environ 300', () => {
    expect(new Set(SOLUTIONS).size).toBe(SOLUTIONS.length);
    expect(SOLUTIONS.every((w) => /^[A-Z]{5}$/.test(w))).toBe(true);
    expect(SOLUTIONS.length).toBeGreaterThanOrEqual(300);
  });

  it('mots acceptés : sans doublon, [A-Z]{5}', () => {
    expect(new Set(ACCEPTED).size).toBe(ACCEPTED.length);
    expect(ACCEPTED.every((w) => /^[A-Z]{5}$/.test(w))).toBe(true);
  });

  it('les solutions sont acceptées', () => {
    expect(SOLUTIONS.every((w) => isAccepted(w))).toBe(true);
  });

  it('normalize retire accents et casse', () => {
    expect(normalize('écoLE')).toBe('ECOLE');
    expect(normalize(' cœur ')).toBe('COEUR');
    expect(normalize('él-ève!')).toBe('ELEVE');
  });
});

describe('generate / solve', () => {
  it(`${UNIQUENESS_DAYS} graines : mot valide, solution unique`, () => {
    for (const day of uniquenessDays) {
      const puzzle = sidequestGame.generate(createRng(dailySeed('sidequest', day)));
      expect(SOLUTIONS).toContain(puzzle.target);
      expect(sidequestGame.solve?.(puzzle, 2)).toBe(1);
    }
  });

  it(`un joueur méthodique trouve chaque mot de ${UNIQUENESS_DAYS} jours en ${MAX_TRIES} essais au plus, guidé par les seuls indices`, () => {
    // Stratégie : parmi les mots encore compatibles avec tous les indices, jouer celui qui répartit le mieux les
    // candidats entre les réponses possibles (direction + température). Le mot caché est alors la seule issue.
    const S = [...SOLUTIONS];
    const key = (g: string, t: string): string => {
      const f = feedback(g, t);
      return `${f.dir}${f.band}`;
    };
    const cache = new Map<string, number>();
    const tries = (target: string): number => {
      let cand = S;
      for (let n = 1; n <= MAX_TRIES; n++) {
        const step = Math.max(1, Math.floor(cand.length / 60));
        let best = cand[0] as string;
        let bestMax = Infinity;
        for (let k = 0; k < cand.length; k += step) {
          const g = cand[k] as string;
          const counts = new Map<string, number>();
          for (const c of cand) counts.set(key(g, c), (counts.get(key(g, c)) ?? 0) + 1);
          const max = Math.max(...counts.values());
          if (max < bestMax) [best, bestMax] = [g, max];
        }
        if (best === target) return n;
        const want = key(best, target);
        cand = cand.filter((c) => key(best, c) === want);
        if (cand.length === 1) return cand[0] === target ? n + 1 : 99;
      }
      return 99;
    };
    for (const day of uniquenessDays) {
      const target = sidequestGame.generate(createRng(dailySeed('sidequest', day))).target;
      let n = cache.get(target);
      if (n === undefined) cache.set(target, (n = tries(target)));
      expect(n, `${day} ${target}`).toBeLessThanOrEqual(MAX_TRIES);
    }
  });

  it('solve rejette un mot hors solutions', () => {
    expect(sidequestGame.solve?.({ target: 'ZZZZZ' }, 2)).toBe(0);
  });

  it('déterministe', () => {
    const a = sidequestGame.generate(createRng(dailySeed('sidequest', '2026-12-08')));
    const b = sidequestGame.generate(createRng(dailySeed('sidequest', '2026-12-08')));
    expect(a).toEqual(b);
  });
});
