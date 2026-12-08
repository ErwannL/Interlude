/**
 * Bascule du puzzle du jour : le jour est celui de l'horloge UTC (dayKey), jamais le fuseau local.
 * Paris : minuit UTC = 01:00 en hiver, 02:00 en été.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { games } from '../games';
import { createRng, dailySeed, dayKey } from './seed';

const ZONES = ['Europe/Paris', 'America/New_York', 'Asia/Tokyo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC'] as const;
const originalTz = process.env['TZ'];

afterEach(() => {
  vi.useRealTimers();
  if (originalTz === undefined) delete process.env['TZ'];
  else process.env['TZ'] = originalTz;
});

/** Ce que main.ts calcule au chargement : le jour, la graine, puis le puzzle de chaque jeu. */
function todaysPuzzles(): { day: string; seeds: number[]; puzzles: string[] } {
  const day = dayKey();
  const picked = games.filter((g) => ['pausa', 'entracte', 'respire', 'relais'].includes(g.id));
  return {
    day,
    seeds: picked.map((g) => dailySeed(g.id, day)),
    puzzles: picked.map((g) => JSON.stringify(g.generate(createRng(dailySeed(g.id, day))))),
  };
}

function at(tz: string, iso: string): ReturnType<typeof todaysPuzzles> {
  process.env['TZ'] = tz;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
  return todaysPuzzles();
}

describe('bascule du puzzle du jour (UTC)', () => {
  it('le fuseau est bien simulé : le jour local diffère du jour UTC', () => {
    process.env['TZ'] = 'Europe/Paris';
    const d = new Date('2026-12-09T23:30:00Z'); // 00:30 le 10 à Paris
    expect(d.getDate()).toBe(10);
    expect(dayKey(d)).toBe('2026-12-09');
    process.env['TZ'] = 'America/New_York';
    expect(d.getDate()).toBe(9);
  });

  it('Paris 00:30 locale (23:30 UTC la veille) et New York au même instant : même puzzle, celui du jour UTC', () => {
    const instant = '2026-12-09T23:30:00Z';
    const paris = at('Europe/Paris', instant);
    const ny = at('America/New_York', instant);
    expect(paris.day).toBe('2026-12-09');
    expect(ny).toEqual(paris);
  });

  it('tous les fuseaux, en hiver comme en été, voient le même puzzle au même instant', () => {
    for (const iso of ['2026-12-09T23:59:59.999Z', '2026-12-10T00:00:00.000Z', '2026-07-09T22:30:00Z', '2026-07-09T23:30:00Z']) {
      const [first, ...rest] = ZONES.map((z) => at(z, iso));
      for (const other of rest) expect(other, iso).toEqual(first);
      expect(first?.day).toBe(iso.slice(0, 10));
    }
  });

  it('23:59:59 UTC et 00:00:00 UTC : le puzzle change, dans tous les fuseaux', () => {
    for (const zone of ZONES) {
      const before = at(zone, '2026-12-09T23:59:59Z');
      const after = at(zone, '2026-12-10T00:00:00Z');
      expect(before.day, zone).toBe('2026-12-09');
      expect(after.day, zone).toBe('2026-12-10');
      expect(after.seeds, zone).not.toEqual(before.seeds);
      expect(after.puzzles, zone).not.toEqual(before.puzzles);
    }
  });

  it('la bascule tombe à 01:00 à Paris en hiver et 02:00 en été', () => {
    const hour = (iso: string): string =>
      new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
    expect(hour('2026-12-10T00:00:00Z')).toBe('01:00');
    expect(hour('2026-07-10T00:00:00Z')).toBe('02:00');
  });
});
