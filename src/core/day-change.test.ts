import { describe, expect, it } from 'vitest';
import { ApiError } from '../orqea/client';
import { formatNextSwitch, isNoStartError, isStaleDay, nextUtcMidnight } from './day-change';
import { createMemoryStore, getStreak, recordSolvedDay } from './storage';

describe('isStaleDay', () => {
  it('faux le même jour UTC, vrai dès minuit UTC', () => {
    expect(isStaleDay('2026-12-09', new Date('2026-12-09T23:59:59.999Z'))).toBe(false);
    expect(isStaleDay('2026-12-09', new Date('2026-12-10T00:00:00.000Z'))).toBe(true);
  });
  it('suit le jour UTC, pas le jour local', () => {
    // 00:30 le 10 à Paris = 23:30 UTC le 9
    expect(isStaleDay('2026-12-09', new Date('2026-12-09T23:30:00Z'))).toBe(false);
  });
});

describe('isNoStartError', () => {
  it('reconnaît 422 no_start uniquement', () => {
    expect(isNoStartError(new ApiError(422, 'no_start'))).toBe(true);
    expect(isNoStartError(new ApiError(422, 'too_fast'))).toBe(false);
    expect(isNoStartError(new ApiError(500, 'no_start'))).toBe(false);
    expect(isNoStartError(new Error('x'))).toBe(false);
    expect(isNoStartError(null)).toBe(false);
  });
});

describe('série conservée au changement de jour', () => {
  it('résolu la veille puis rechargé après minuit UTC : la série reste vivante', () => {
    const store = createMemoryStore();
    recordSolvedDay('2026-12-08', store);
    recordSolvedDay('2026-12-09', store);
    expect(getStreak('2026-12-09', store)).toBe(2);
    expect(getStreak('2026-12-10', store)).toBe(2);
    expect(getStreak('2026-12-11', store)).toBe(0);
  });
});

describe('prochaine bascule', () => {
  it('prochain minuit UTC', () => {
    expect(nextUtcMidnight(new Date('2026-12-09T15:00:00Z')).toISOString()).toBe('2026-12-10T00:00:00.000Z');
    expect(nextUtcMidnight(new Date('2026-12-10T00:00:00Z')).toISOString()).toBe('2026-12-11T00:00:00.000Z');
  });
  it('affiché en heure locale (hiver et été)', () => {
    const winter = new Date('2026-12-09T15:00:00Z');
    const summer = new Date('2026-07-09T15:00:00Z');
    expect(formatNextSwitch(winter, 'fr-FR', 'Europe/Paris')).toBe('Prochain puzzle à 01:00 (heure locale)');
    expect(formatNextSwitch(summer, 'fr-FR', 'Europe/Paris')).toBe('Prochain puzzle à 02:00 (heure locale)');
    expect(formatNextSwitch(winter, 'fr-FR', 'America/New_York')).toBe('Prochain puzzle à 19:00 (heure locale)');
    expect(formatNextSwitch(winter, 'fr-FR', 'UTC')).toBe('Prochain puzzle à 00:00 (heure locale)');
  });
});
