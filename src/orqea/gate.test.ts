// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { GAME_BLURBS, TAGLINE, buildGate, gateContent, parseOrqeaAppUrl, presentedGames } from './gate';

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

describe('page de présentation publique', () => {
  const registry = [
    { id: 'inconnu', name: 'Inconnu' },
    ...Object.keys(GAME_BLURBS).map((id) => ({ id, name: id[0]?.toUpperCase() + id.slice(1) })),
  ];
  const build = (): HTMLElement[] =>
    buildGate('https://app.orqea.example', document, registry, (id) => {
      const s = document.createElement('span');
      s.className = 'icon';
      s.dataset.icon = id;
      return s;
    });

  it('liste les 10 jeux (sans les jeux non décrits), avec nom, icône et description', () => {
    expect(presentedGames(registry)).toHaveLength(10);
    const items = build().flatMap((n) => [...n.querySelectorAll('li.presentation-game')]);
    expect(items).toHaveLength(10);
    expect(items.map((li) => li.querySelector('h3')?.textContent)).not.toContain('Inconnu');
    for (const li of items) {
      expect(li.querySelector('.icon')).not.toBeNull();
      expect(li.querySelector('p')?.textContent?.length).toBeGreaterThan(20);
    }
  });
  it('explique le principe et garde le lien « Ouvrir Orqea »', () => {
    const nodes = build();
    const text = nodes.map((n) => n.textContent).join(' ');
    expect(text).toContain('2 à 5 minutes');
    expect(text).toMatch(/classement d’équipe/);
    expect(text).toMatch(/série/);
    expect(text).toMatch(/défis/);
    expect(TAGLINE).toBe('Détendez-vous pendant que vos agents traitent vos tâches.');
    const links = nodes.flatMap((n) => [...n.querySelectorAll('a')]);
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute('href')).toBe('https://app.orqea.example/');
    expect(links[0]?.textContent).toBe('Ouvrir Orqea');
  });
  it('ne monte aucun jeu : ni bouton, ni canvas, ni chrono', () => {
    const host = document.createElement('div');
    host.append(...build());
    expect(host.querySelector('button, canvas, [role="timer"], input')).toBeNull();
  });
});
