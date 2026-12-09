import { describe, expect, it } from 'vitest';
import { UNIQUENESS_DAYS, uniquenessDays } from './uniqueness-days';

describe('fenêtre des tests d’unicité', () => {
  it('commence le 2026-12-08, premier jour du chantier, et compte UNIQUENESS_DAYS jours consécutifs', () => {
    expect(uniquenessDays).toHaveLength(UNIQUENESS_DAYS);
    expect(uniquenessDays[0]).toBe('2026-12-08');
    // La fenêtre couvre la fin de 2026 et le passage à 2027 (puzzles réellement joués dès la mise en service).
    if (UNIQUENESS_DAYS >= 25) {
      expect(uniquenessDays).toContain('2026-12-31');
      expect(uniquenessDays).toContain('2027-01-01');
    }
  });

  it('365 jours par défaut', () => {
    if (process.env.UNIQUENESS_DAYS === undefined || process.env.UNIQUENESS_DAYS === '') expect(UNIQUENESS_DAYS).toBe(365);
  });
});
