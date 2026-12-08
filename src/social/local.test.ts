import { beforeEach, describe, expect, it } from 'vitest';
import { recordSolvedDay, saveProgress } from '../core/storage';
import type { Player } from './backend';
import { eraseData, exportData } from './data';
import { ensurePlayer, getPlayer, LocalTeamBackend, MAX_CHALLENGES, setDisplayName } from './local';
import { createFullMemoryStore, type FullStore } from './store';

const DAY = '2026-12-08';
const now = (): Date => new Date(`${DAY}T10:00:00Z`);
const p = (id: string, displayName = id): Player => ({ id, displayName });
const sub = (player: Player, timeMs: number, moves: number, solved = true) => ({
  gameId: 'focus',
  date: DAY,
  timeMs,
  moves,
  solved,
  player,
});

let store: FullStore;
let backend: LocalTeamBackend;
beforeEach(() => {
  store = createFullMemoryStore();
  backend = new LocalTeamBackend(store, now);
});

describe('LocalTeamBackend : classement', () => {
  it('soumet puis classe de façon déterministe', async () => {
    await backend.submitResult(sub(p('a'), 9000, 10));
    await backend.submitResult(sub(p('b'), 5000, 12));
    await backend.submitResult(sub(p('c'), 1000, 3, false));
    const board = await backend.getLeaderboard('focus', DAY);
    expect(board.map((e) => e.player.id)).toEqual(['b', 'a', 'c']);
  });

  it('un seul résultat par joueur, jeu et jour (le premier fait foi)', async () => {
    await backend.submitResult(sub(p('a'), 9000, 10));
    await backend.submitResult(sub(p('a'), 1, 1));
    const board = await backend.getLeaderboard('focus', DAY);
    expect(board).toHaveLength(1);
    expect(board[0]?.timeMs).toBe(9000);
  });

  it('sépare les jeux et les jours', async () => {
    await backend.submitResult(sub(p('a'), 1, 1));
    expect(await backend.getLeaderboard('pausa', DAY)).toEqual([]);
    expect(await backend.getLeaderboard('focus', '2026-12-07')).toEqual([]);
  });

  it('rejette les soumissions invalides', async () => {
    await expect(backend.submitResult({ ...sub(p('a'), 1, 1), gameId: 'Bad Game' })).rejects.toThrow();
    await expect(backend.submitResult({ ...sub(p('a'), 1, 1), timeMs: -5 })).rejects.toThrow();
    await expect(backend.submitResult({ ...sub(p('a'), 1, 1), date: 'x' })).rejects.toThrow();
    await expect(backend.submitResult({ ...sub(p('a'), 1, 1), player: { id: '', displayName: 'x' } })).rejects.toThrow();
  });

  it('ignore les données stockées corrompues', async () => {
    store.setItem('interlude:v1:team:results:2026-12-08:focus', '{pas du json');
    expect(await backend.getLeaderboard('focus', DAY)).toEqual([]);
    store.setItem('interlude:v1:team:results:2026-12-08:focus', JSON.stringify([{ nope: 1 }, 'x']));
    expect(await backend.getLeaderboard('focus', DAY)).toEqual([]);
  });

  it('utilise l’espace de noms interlude:v1:team:', async () => {
    await backend.submitResult(sub(p('a'), 1, 1));
    await backend.shareResult('salut');
    expect(store.keys().every((k) => k.startsWith('interlude:v1:team:'))).toBe(true);
  });
});

describe('LocalTeamBackend : séries', () => {
  it('reprend la série existante et retient le record', async () => {
    recordSolvedDay('2026-12-06', store);
    recordSolvedDay('2026-12-07', store);
    recordSolvedDay(DAY, store);
    expect(await backend.getStreaks()).toEqual({ current: 3, best: 3 });
    // La série casse plus tard, le record reste.
    const later = new LocalTeamBackend(store, () => new Date('2026-12-20T10:00:00Z'));
    expect(await later.getStreaks()).toEqual({ current: 0, best: 3 });
  });

  it('commence à zéro', async () => {
    expect(await backend.getStreaks()).toEqual({ current: 0, best: 0 });
  });
});

describe('LocalTeamBackend : fil d’équipe', () => {
  it('publie, du plus récent au plus ancien, avec plafond et nettoyage', async () => {
    await backend.shareResult('un');
    await backend.shareResult('  deux\u0000 ');
    const feed = await backend.listFeed();
    expect(feed.map((f) => f.text)).toEqual(['deux', 'un']);
    for (let i = 0; i < 80; i++) await backend.shareResult(`m${i}`);
    expect((await backend.listFeed()).length).toBe(50);
    await expect(backend.shareResult('   ')).rejects.toThrow();
  });
});

describe('LocalTeamBackend : défis', () => {
  const input = { gameId: 'focus', date: DAY, from: p('a', 'Anna'), target: { timeMs: 60_000, moves: 12 } };

  it('crée, liste, et déduplique un défi identique', async () => {
    const c1 = await backend.sendChallenge({ ...input, toName: 'Bob' });
    const c2 = await backend.sendChallenge({ ...input, toName: 'Bob' });
    expect(c2.id).toBe(c1.id);
    expect(c1.status).toBe('pending');
    expect((await backend.listChallenges()).items).toHaveLength(1);
  });

  it('répond : gagné, perdu, égalité, non résolu', async () => {
    const c = await backend.receiveChallenge(input);
    expect((await backend.respondChallenge(c.id, { solved: true, timeMs: 50_000, moves: 20 })).status).toBe('won');
    expect((await backend.respondChallenge(c.id, { solved: true, timeMs: 70_000, moves: 1 })).status).toBe('lost');
    expect((await backend.respondChallenge(c.id, { solved: true, timeMs: 60_000, moves: 12 })).status).toBe('draw');
    expect((await backend.respondChallenge(c.id, { solved: false, timeMs: 1, moves: 1 })).status).toBe('lost');
    expect((await backend.listChallenges()).items[0]?.response?.solved).toBe(false);
  });

  it('rejette un défi inconnu ou invalide', async () => {
    await expect(backend.respondChallenge('inconnu', { solved: true, timeMs: 1, moves: 1 })).rejects.toThrow();
    await expect(backend.sendChallenge({ ...input, date: '2026-13-40' })).rejects.toThrow();
    await expect(backend.sendChallenge({ ...input, target: { timeMs: -1, moves: 1 } })).rejects.toThrow();
    const c = await backend.sendChallenge(input);
    await expect(backend.respondChallenge(c.id, { solved: true, timeMs: 1.5, moves: 1 })).rejects.toThrow();
  });

  it('plafonne le nombre de défis conservés', async () => {
    for (let i = 0; i < MAX_CHALLENGES + 10; i++) {
      await backend.sendChallenge({ ...input, target: { timeMs: 1000 + i, moves: 1 } });
    }
    expect((await backend.listChallenges({ limit: MAX_CHALLENGES })).items.length).toBe(MAX_CHALLENGES);
  });

  it('pagine : 20 par défaut, ordre stable, curseur opaque, sans doublon', async () => {
    for (let i = 0; i < 45; i++) await backend.sendChallenge({ ...input, target: { timeMs: 1000 + i, moves: 1 } });
    const p1 = await backend.listChallenges();
    expect(p1.items).toHaveLength(20);
    expect(p1.nextCursor).toMatch(/^[A-Za-z0-9_-]+$/);
    const p2 = await backend.listChallenges({ cursor: p1.nextCursor as string });
    const p3 = await backend.listChallenges({ cursor: p2.nextCursor as string, limit: 50 });
    expect(p2.items).toHaveLength(20);
    expect(p3.items).toHaveLength(5);
    expect(p3.nextCursor).toBeNull();
    const ids = [...p1.items, ...p2.items, ...p3.items].map((c) => c.id);
    expect(new Set(ids).size).toBe(45);
    const keys = [...p1.items, ...p2.items, ...p3.items].map((c) => `${c.createdAt}|${c.id}`);
    expect(keys).toEqual([...keys].sort().reverse());
  });

  it('refuse un curseur ou une limite invalides', async () => {
    await expect(backend.listChallenges({ cursor: '!!!' })).rejects.toThrow();
    await expect(backend.listChallenges({ limit: 0 })).rejects.toThrow();
    await expect(backend.listChallenges({ limit: 51 })).rejects.toThrow();
  });
});

describe('identité locale', () => {
  it('crée un pseudonyme par défaut puis le conserve', () => {
    expect(getPlayer(store)).toBeNull();
    const a = ensurePlayer(store);
    expect(a.displayName).toMatch(/^Joueur-/);
    expect(ensurePlayer(store)).toEqual(a);
  });

  it('change le pseudonyme en nettoyant, refuse le vide', () => {
    const a = ensurePlayer(store);
    const b = setDisplayName(store, '  Léa\u0007  ');
    expect(b).toEqual({ id: a.id, displayName: 'Léa' });
    expect(setDisplayName(store, '   ')).toBeNull();
    expect(setDisplayName(store, 12)).toBeNull();
    expect(getPlayer(store)?.displayName).toBe('Léa');
  });
});

describe('RGPD : export et effacement', () => {
  it('exporte uniquement les clés interlude:v1:*, JSON analysé', async () => {
    saveProgress('focus', DAY, { solved: true, timeMs: 1, moves: 1 }, store);
    await backend.submitResult(sub(ensurePlayer(store), 5, 5));
    store.setItem('autre-appli:cle', 'secret');
    store.setItem('interlude:v1:brut', 'pas json');
    const dump = exportData(store, now());
    expect(dump.exportedAt).toBe('2026-12-08T10:00:00.000Z');
    expect(Object.keys(dump.data)).not.toContain('autre-appli:cle');
    expect(dump.data['interlude:v1:progress:focus:2026-12-08']).toEqual({ solved: true, timeMs: 1, moves: 1 });
    expect(dump.data['interlude:v1:brut']).toBe('pas json');
    expect(() => JSON.stringify(dump)).not.toThrow();
  });

  it('efface toutes les clés interlude:v1:* et rien d’autre', async () => {
    saveProgress('focus', DAY, { solved: true, timeMs: 1, moves: 1 }, store);
    recordSolvedDay(DAY, store);
    await backend.submitResult(sub(ensurePlayer(store), 5, 5));
    await backend.shareResult('x');
    store.setItem('autre-appli:cle', 'garde');
    const n = eraseData(store);
    expect(n).toBeGreaterThanOrEqual(5);
    expect(store.keys()).toEqual(['autre-appli:cle']);
    expect(await backend.getLeaderboard('focus', DAY)).toEqual([]);
    expect(getPlayer(store)).toBeNull();
    expect(eraseData(store)).toBe(0);
  });
});
