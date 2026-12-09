/** Le serveur calcule le jour comme le client : horloge UTC. Bascule à minuit UTC, quel que soit le fuseau du processus. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayKey } from '../../src/core/seed.js';
import { play } from './play.js';
import { startHarness, type Harness } from './harness.js';

let h: Harness;
let alice: string;
const originalTz = process.env['TZ'];

beforeAll(async () => {
  h = await startHarness();
  alice = await h.login('tok-alice');
});
afterAll(async () => {
  if (originalTz === undefined) delete process.env['TZ'];
  else process.env['TZ'] = originalTz;
  await h.close();
});

/** Avance l'horloge puis ouvre une session neuve (le TTL de 12 h ferait expirer l'ancienne). */
async function setClock(t: number): Promise<void> {
  h.clock.t = t;
  alice = await h.login('tok-alice');
}
const body = (date: string) => ({ gameId: 'pausa', date, target: { timeMs: 1, moves: 1 } });
/** Le serveur accepte les dates jusqu'à J+1 (UTC) : sonder deux dates voisines révèle son « aujourd'hui ». */
async function accepted(date: string): Promise<boolean> {
  // Fenêtre de dates contrôlée avant le résultat : 422 no_result = date acceptée, 400 = hors fenêtre.
  return (await h.req('POST', '/api/challenges', { cookie: alice, body: body(date) })).status === 422;
}

describe('jour du serveur = jour UTC du client', () => {
  it('à 23:59:59 UTC le serveur est encore le 9 (J+1 = le 10), à 00:00:00 UTC il est le 10 (J+1 = le 11)', async () => {
    for (const tz of ['Europe/Paris', 'America/New_York', 'Pacific/Kiritimati', 'UTC']) {
      process.env['TZ'] = tz;
      await setClock(Date.UTC(2026, 11, 9, 23, 59, 59));
      expect(dayKey(new Date(h.clock.t))).toBe('2026-12-09');
      expect(await accepted('2026-12-10'), `${tz} 23:59:59`).toBe(true);
      expect(await accepted('2026-12-11'), `${tz} 23:59:59`).toBe(false);

      await setClock(Date.UTC(2026, 11, 10, 0, 0, 0));
      expect(dayKey(new Date(h.clock.t))).toBe('2026-12-10');
      expect(await accepted('2026-12-11'), `${tz} 00:00:00`).toBe(true);
      expect(await accepted('2026-12-12'), `${tz} 00:00:00`).toBe(false);
    }
  });

  it('Paris 00:30 locale (23:30 UTC) : le serveur reste sur le jour UTC précédent', async () => {
    process.env['TZ'] = 'Europe/Paris';
    await setClock(Date.UTC(2026, 11, 9, 23, 30, 0));
    expect(await accepted('2026-12-11')).toBe(false);
    expect(await accepted('2026-12-10')).toBe(true);
  });

  it('les séries se comptent depuis le jour UTC du serveur', async () => {
    await setClock(Date.UTC(2027, 0, 5, 23, 59, 59));
    const r = await play(h, alice, { gameId: 'pausa', date: '2027-01-05' });
    expect(r.status).toBe(201);
    const streak = async (): Promise<number> => ((await h.req('GET', '/api/streaks', { cookie: alice })).body as { current: number }).current;
    expect(await streak()).toBe(1);
    await setClock(Date.UTC(2027, 0, 6, 0, 0, 0)); // nouveau jour : la série tient (hier résolu)
    expect(await streak()).toBe(1);
    await setClock(Date.UTC(2027, 0, 7, 0, 0, 0)); // un jour entier sans jouer : série rompue
    expect(await streak()).toBe(0);
  });
});
