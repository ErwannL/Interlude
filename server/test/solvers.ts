import type { PlayMode } from '../../src/core/play-mode.js';
/** Solveurs de test : produisent l'état final (tel qu'émis par `onState`) qui résout le puzzle d'un jeu. */
import { LEAD_IN, beatTimes, timingFor, type CadencePuzzle } from '../../src/games/cadence/logic.js';
import { solveOne, type EntractePuzzle } from '../../src/games/entracte/logic.js';
import { solveOne as solveEsquisse, type EsquissePuzzle } from '../../src/games/esquisse/logic.js';
import type { FocusPuzzle } from '../../src/games/focus/logic.js';
import { findConflicts, type PausaPuzzle } from '../../src/games/pausa/logic.js';
import { ACCEPTED } from '../../src/games/relais/accepted.js';
import { validateStep, type RelaisPuzzle } from '../../src/games/relais/logic.js';
import { solveOne as solvePasserellesOne, type PasserellesPuzzle } from '../../src/games/passerelles/logic.js';
import { isSolved as respireSolved, neighbors, type RespirePuzzle } from '../../src/games/respire/logic.js';
import type { SidequestPuzzle } from '../../src/games/sidequest/logic.js';
import { COLUMNS, type SprintPuzzle } from '../../src/games/sprint/logic.js';

function solvePausa(p: PausaPuzzle): { clicks: number[] } {
  const pieces: number[] = [];
  const rec = (row: number): boolean => {
    if (row === p.size) return true;
    for (let c = 0; c < p.size; c++) {
      pieces.push(row * p.size + c);
      if (findConflicts(p, pieces).size === 0 && rec(row + 1)) return true;
      pieces.pop();
    }
    return false;
  };
  if (!rec(0)) throw new Error('pausa : aucune solution');
  // Deux clics par pièce : vide -> croix -> pièce.
  return { clicks: pieces.flatMap((i) => [i, i]) };
}

function solveRespire(p: RespirePuzzle): { actions: number[] } {
  const n = p.size;
  const total = n * n;
  const visited = new Array<boolean>(total).fill(false);
  const path: number[] = [];
  const connected = (head: number, remaining: number): boolean => {
    const seen = new Set<number>([head]);
    const stack = [head];
    while (stack.length > 0) {
      for (const w of neighbors(stack.pop() as number, n)) {
        if (!visited[w] && !seen.has(w)) {
          seen.add(w);
          stack.push(w);
        }
      }
    }
    return seen.size - 1 === remaining;
  };
  const rec = (head: number, next: number): boolean => {
    if (path.length === total) return respireSolved(p, path);
    for (const w of neighbors(head, n)) {
      const v = p.numbers[w] as number;
      if (visited[w] || (v !== 0 && v !== next)) continue;
      visited[w] = true;
      path.push(w);
      if (connected(w, total - path.length) && rec(w, v !== 0 ? next + 1 : next)) return true;
      path.pop();
      visited[w] = false;
    }
    return false;
  };
  const start = p.numbers.indexOf(1);
  visited[start] = true;
  path.push(start);
  if (!rec(start, 2)) throw new Error('respire : aucune solution');
  return { actions: path };
}

function solveRelais(p: RelaisPuzzle): { chain: string[] } {
  const buckets = new Map<string, string[]>();
  for (const w of ACCEPTED) {
    for (let i = 0; i < 4; i++) {
      const key = `${w.slice(0, i)}_${w.slice(i + 1)}`;
      buckets.set(key, [...(buckets.get(key) ?? []), w]);
    }
  }
  const prev = new Map<string, string>([[p.start, '']]);
  const queue = [p.start];
  for (let head = 0; head < queue.length && !prev.has(p.end); head++) {
    const u = queue[head] as string;
    for (let i = 0; i < 4; i++) {
      for (const v of buckets.get(`${u.slice(0, i)}_${u.slice(i + 1)}`) ?? []) {
        if (!prev.has(v) && validateStep(u, v) === null) {
          prev.set(v, u);
          queue.push(v);
        }
      }
    }
  }
  const chain = [p.end];
  while (chain[0] !== p.start) chain.unshift(prev.get(chain[0] as string) as string);
  return { chain };
}

/** État final qui résout `puzzle` pour `gameId`. */
export function solutionFor(gameId: string, puzzle: unknown, mode: PlayMode = 'normal'): unknown {
  switch (gameId) {
    case 'entracte': {
      const cells = solveOne(puzzle as EntractePuzzle);
      if (!cells) throw new Error('entracte : aucune solution');
      const given = (puzzle as EntractePuzzle).cells;
      // Vide -> soleil (1 clic) -> lune (2 clics).
      return { clicks: cells.flatMap((v, i) => (given[i] !== -1 ? [] : v === 0 ? [i] : [i, i])) };
    }
    case 'esquisse': {
      const image = solveEsquisse(puzzle as EsquissePuzzle);
      if (!image) throw new Error('esquisse : aucune solution');
      // Un clic par case noire.
      return { clicks: image.flatMap((v, i) => (v === 1 ? [i] : [])) };
    }
    case 'pausa':
      return solvePausa(puzzle as PausaPuzzle);
    case 'respire':
      return solveRespire(puzzle as RespirePuzzle);
    case 'passerelles': {
      const bridges = solvePasserellesOne(puzzle as PasserellesPuzzle);
      if (!bridges) throw new Error('passerelles : aucune solution');
      // Un clic par pont : liaison jouée autant de fois que de ponts (0 -> 1 -> 2).
      return { actions: bridges.flatMap((w, k) => Array.from({ length: w }, () => k)) };
    }
    case 'sidequest':
      return { guesses: [(puzzle as SidequestPuzzle).target] };
    case 'relais':
      return solveRelais(puzzle as RelaisPuzzle);
    case 'focus': {
      const cards = (puzzle as FocusPuzzle).cards;
      const bySymbol = new Map<string, number[]>();
      cards.forEach((s, i) => bySymbol.set(s, [...(bySymbol.get(s) ?? []), i]));
      return { flips: [...bySymbol.values()].flat() };
    }
    case 'sprint':
      return { log: (puzzle as SprintPuzzle).cards.map((c) => [c.id, COLUMNS.findIndex((k) => k.id === c.column)]) };
    case 'cadence':
      return { outcome: 'solved', taps: beatTimes(puzzle as CadencePuzzle, LEAD_IN, timingFor(mode).scale) };
    default:
      throw new Error(`jeu inconnu : ${gameId}`);
  }
}
