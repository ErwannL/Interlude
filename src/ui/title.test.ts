// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { setPageTitle, titleFor } from './title';

describe('titre du document', () => {
  it('« Page · Interlude », ou « Interlude » seul', () => {
    expect(titleFor('Pausa')).toBe('Pausa · Interlude');
    expect(titleFor()).toBe('Interlude');
  });
  it('met à jour document.title', () => {
    setPageTitle('Équipe');
    expect(document.title).toBe('Équipe · Interlude');
    setPageTitle();
    expect(document.title).toBe('Interlude');
  });
});

describe('pastille du titre', () => {
  it('préfixe « (n) » puis la retire', async () => {
    const { setTitleBadge } = await import('./title');
    setPageTitle('Pausa');
    setTitleBadge(1);
    expect(document.title).toBe('(1) Pausa · Interlude');
    setTitleBadge(0);
    expect(document.title).toBe('Pausa · Interlude');
  });
});
