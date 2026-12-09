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

  it('confidentialité : compte Orqea obligatoire, sans mode invité ni affirmation périmée', () => {
    const t = text('confidentialite');
    expect(t).toContain('Compte Orqea obligatoire');
    expect(t).toContain('aucun mode invité');
    expect(t).not.toMatch(/Sans connexion Orqea, Interlude enregistre/);
    expect(t).not.toContain('équipe locale');
    expect(t).toContain('interlude_sid');
    expect(t).toContain('12 h');
    for (const k of ['identifiant Orqea', 'résultats de jeux', 'messages du fil', 'défis', 'scellé', 'revérifier périodiquement', 'exporter', 'supprimer', 'entraîner un modèle']) {
      expect(t).toContain(k);
    }
    expect(t).toContain('Hébergeur : À compléter');
    expect(t).not.toContain('Pas de cookie');
    expect(t).not.toContain('Aucun compte n’est nécessaire');
    expect(t).not.toMatch(/Rien n’est envoyé à un serveur\.\s*$/m);
  });

  it('confidentialité : notice et accord à la première connexion, conservation de 12 mois, données complètes', () => {
    const t = text('confidentialite');
    expect(t).toContain('Information et accord à la première connexion');
    expect(t).toContain('J’accepte');
    expect(t).toContain('Refuser et quitter');
    expect(t).toContain('12 mois');
    expect(t).toContain('supprimé automatiquement');
    expect(t).toContain('instants de départ');
    expect(t).toContain('nom de votre équipe');
  });
});
