import { describe, expect, it } from 'vitest';
import { parseInbound, readyPayload } from './protocol';

const auth = {
  v: 1,
  type: 'orqea:auth',
  token: 't',
  expiresAt: 2_000_000_000_000,
  user: { id: 'u', displayName: 'Alice' },
  team: { id: 't', name: 'Équipe' },
};

describe('protocole Orqea', () => {
  it('accepte les trois messages valides', () => {
    expect(parseInbound(auth)?.type).toBe('orqea:auth');
    expect(parseInbound({ v: 1, type: 'orqea:agent-progress', tasks: [{ id: 'a', title: 'T', progress: 0.5 }] })?.type).toBe(
      'orqea:agent-progress',
    );
    expect(parseInbound({ v: 1, type: 'orqea:task-done', taskId: 'a', title: 'T' })?.type).toBe('orqea:task-done');
  });

  it('refuse une mauvaise version, un type inconnu ou une forme invalide', () => {
    expect(parseInbound({ ...auth, v: 2 })).toBeNull();
    expect(parseInbound({ ...auth, v: undefined })).toBeNull();
    expect(parseInbound({ ...auth, type: 'orqea:autre' })).toBeNull();
    expect(parseInbound({ ...auth, token: '' })).toBeNull();
    expect(parseInbound({ ...auth, user: { id: 'u' } })).toBeNull();
    expect(parseInbound({ v: 1, type: 'orqea:agent-progress', tasks: [{ id: 'a', title: 'T', progress: 1.5 }] })).toBeNull();
    expect(parseInbound({ v: 1, type: 'orqea:task-done', taskId: 'a' })).toBeNull();
    expect(parseInbound('texte')).toBeNull();
    expect(parseInbound(null)).toBeNull();
  });

  it('le message ready est versionné', () => {
    expect(readyPayload()).toEqual({ v: 1, type: 'interlude:ready' });
  });
});
