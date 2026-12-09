/**
 * Parité client/serveur : pour chaque jeu du registre, le puzzle généré par le navigateur (même graine) est résolu avec
 * l'état final que le jeu émettrait, et le serveur le valide en régénérant le puzzle de son côté.
 */
import { describe, expect, it } from 'vitest';
import { GAME_IDS, type GameId } from '../../server/src/games';
import { verifySolution } from '../../server/src/verify';
import { solutionFor } from '../../server/test/solvers';
import { createRng, dailySeed } from '../core/seed';
import { games } from './index';
import { TOLERANCE, beatTimes, evaluateTaps, type CadencePuzzle } from './cadence/logic';

const DAYS = ['2026-12-08', '2026-12-09', '2026-12-10'];

describe('les jeux du client et la vérification serveur concordent', () => {
  it('la liste des jeux serveur est celle du registre', () => {
    expect([...GAME_IDS].sort()).toEqual(games.map((g) => g.id).sort());
  });

  it('le jeu gabarit Demo n’est ni dans le registre de production ni dans GAME_IDS', () => {
    expect(games.map((g) => g.id)).not.toContain('demo');
    expect([...GAME_IDS] as string[]).not.toContain('demo');
  });

  for (const game of games) {
    it(`${game.id} : la solution du puzzle client est validée par le serveur`, () => {
      for (const day of DAYS) {
        const puzzle: unknown = game.generate(createRng(dailySeed(game.id, day)));
        const v = verifySolution(game.id as GameId, day, solutionFor(game.id, puzzle));
        expect(v, `${game.id} ${day}`).not.toBeNull();
      }
    });
  }
});

describe('evaluateTaps (Cadence)', () => {
  const cadence = games.find((g) => g.id === 'cadence');
  const puzzle = cadence?.generate(createRng(dailySeed('cadence', DAYS[0] as string))) as CadencePuzzle;

  it('réussit avec des taps parfaits, échoue sans tap ou avec des taps parasites', () => {
    const times = beatTimes(puzzle);
    expect(evaluateTaps(puzzle, times).passed).toBe(true);
    expect(evaluateTaps(puzzle, []).passed).toBe(false);
    const noisy = [...times, ...times.map((t) => t + TOLERANCE + 20)].sort((a, b) => a - b);
    expect(evaluateTaps(puzzle, noisy).passed).toBe(false);
  });

  it('ne punit pas un tap avant la première balise', () => {
    const times = beatTimes(puzzle);
    expect(evaluateTaps(puzzle, [100, ...times]).strays).toBe(0);
  });
});
