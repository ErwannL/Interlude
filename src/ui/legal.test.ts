import { describe, expect, it } from 'vitest';
import { findLegal, legalPages } from './legal';

describe('pages légales', () => {
  const text = (slug: string): string =>
    (findLegal(slug)?.sections ?? []).map((s) => `${s.heading} ${s.text}`).join('\n');

  it('mentions légales : éditeur et directeur de la publication nommés', () => {
    const t = text('mentions-legales');
    expect(t).toContain('Éditeur : Erwann Laplante');
    expect(t).toContain('Directeur de la publication : Erwann Laplante');
  });

  it('adresse, contact et hébergeur restent à compléter', () => {
    const t = text('mentions-legales');
    expect(t).toContain('Adresse : À compléter');
    expect(t).toContain('Contact : À compléter');
    expect(t).toContain('Hébergeur : À compléter');
  });

  it('trois pages, dans l’ordre attendu', () => {
    expect(legalPages.map((p) => p.slug)).toEqual(['mentions-legales', 'confidentialite', 'cgu']);
  });
});
