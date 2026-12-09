// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildGate, gateContent, parseOrqeaAppUrl } from './gate';

describe('parseOrqeaAppUrl', () => {
  it('accepte http et https, normalise', () => {
    expect(parseOrqeaAppUrl(' https://app.orqea.example ')).toBe('https://app.orqea.example/');
    expect(parseOrqeaAppUrl('http://localhost:3000/app')).toBe('http://localhost:3000/app');
  });
  it('refuse absent, vide, schéma dangereux ou identifiants', () => {
    for (const v of [undefined, '', '   ', 'javascript:alert(1)', 'data:text/html,x', 'ftp://x.test', 'pas une url', 'https://u:p@x.test']) {
      expect(parseOrqeaAppUrl(v), String(v)).toBeNull();
    }
  });
});

describe('page « Interlude s’ouvre depuis Orqea »', () => {
  it('affiche le titre, le message et le lien vers Orqea', () => {
    const c = gateContent('https://app.orqea.example');
    expect(c.title).toBe('Interlude s’ouvre depuis Orqea');
    expect(c.link?.href).toBe('https://app.orqea.example/');
    const nodes = buildGate('https://app.orqea.example');
    expect(nodes[0]?.textContent).toBe('Interlude s’ouvre depuis Orqea');
    const a = nodes[2]?.querySelector('a');
    expect(a?.getAttribute('href')).toBe('https://app.orqea.example/');
    expect(a?.getAttribute('rel')).toContain('noopener');
  });
  it('sans URL configurée : pas de lien, et jamais de bouton de jeu', () => {
    const nodes = buildGate(undefined);
    expect(nodes).toHaveLength(2);
    expect(nodes.some((n) => n.querySelector('a, button'))).toBe(false);
  });
});
