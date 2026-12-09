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
