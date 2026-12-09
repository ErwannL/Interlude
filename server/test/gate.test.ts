import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { legalPages } from '../../src/ui/legal.js';
import { startHarness, type Harness } from './harness.js';

// Carte 270 : Interlude est un module interne d'Orqea, rien de public. Sans session, tout mène à l'écran
// « Interlude s'ouvre depuis Orqea » ; seules les pages légales, /health, robots.txt et l'API (401) répondent autrement.
let h: Harness;
let cookie: string;

beforeAll(async () => {
  h = await startHarness();
  cookie = await h.login('tok-alice');
});
afterAll(async () => {
  await h.close();
});

const GAME_NAMES = /Pausa|Respire|Entracte|Sidequest|Sprint|Relais|Focus|Cadence|Esquisse|Passerelles/;

const TEN_GAMES = ['Pausa', 'Respire', 'Entracte', 'Sidequest', 'Sprint', 'Relais', 'Focus', 'Cadence', 'Esquisse', 'Passerelles'];

describe('sans session : écran « Interlude s’ouvre depuis Orqea » uniquement', () => {
  it('/ : l’écran, avec bouton Ouvrir Orqea et liens légaux, sans nom de jeu', async () => {
    const r = await h.req('GET', '/');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/^text\/html/);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.text).toContain('<h1>Interlude s’ouvre depuis Orqea</h1>');
    expect(r.text).toContain('<a class="btn" href="https://app.orqea.example/" rel="noopener noreferrer">Ouvrir Orqea</a>');
    expect(r.text).toContain('href="/mentions-legales"');
    expect(r.text).toContain('href="/confidentialite"');
    expect(r.text).not.toMatch(GAME_NAMES);
    for (const name of TEN_GAMES) expect(r.text, name).not.toContain(name);
    expect(r.text).not.toContain('2 à 5 minutes');
    expect(r.text).toContain('<meta name="robots" content="noindex, nofollow">');
    // Ne laisse fuiter ni le fichier du build, ni ses ressources.
    expect(r.text).not.toContain('<title>Interlude</title>');
    expect(r.text).not.toContain('/assets/');
  });

  it('sans URL d’Orqea configurée : pas de bouton', async () => {
    const bare = await startHarness({ orqeaAppUrl: null });
    try {
      const r = await bare.req('GET', '/');
      expect(r.text).not.toContain('Ouvrir Orqea');
      expect(r.text).toContain('Interlude s’ouvre depuis Orqea');
    } finally {
      await bare.close();
    }
  });

  it.each(['/index.html', '/assets/app-abcdef12.js', '/favicon.svg', '/pausa', '/jeux/sprint', '/nope.js', '/%2e%2e/secret.txt', '/.env', '/%00'])(
    '%s : 401 avec l’écran seul, jamais le fichier',
    async (p) => {
      const r = await h.req('GET', p);
      expect(r.status).toBe(401);
      expect(r.text).toContain('Interlude s’ouvre depuis Orqea');
      expect(r.text).not.toContain('console.log(1)');
      expect(r.text).not.toContain('TOP-SECRET');
      expect(r.text).not.toContain('HIDDEN');
      expect(r.text).not.toMatch(GAME_NAMES);
    },
  );

  it('HEAD : mêmes statut et en-têtes, sans corps ; méthodes d’écriture : 405', async () => {
    const r = await h.req('HEAD', '/assets/app-abcdef12.js');
    expect(r.status).toBe(401);
    expect(r.text).toBe('');
    expect((await h.req('POST', '/', { body: {} })).status).toBe(405);
  });

  it('cookie inconnu ou périmé : même écran', async () => {
    const r = await h.req('GET', '/', { cookie: `interlude_sid=${'A'.repeat(43)}` });
    expect(r.text).toContain('<h1>Interlude s’ouvre depuis Orqea</h1>');
    const gone = await h.login('tok-bob');
    await h.req('DELETE', '/api/session', { cookie: gone });
    expect((await h.req('GET', '/assets/app-abcdef12.js', { cookie: gone })).status).toBe(401);
  });

  it('API sans cookie : 401 JSON, jamais l’écran', async () => {
    const r = await h.req('GET', '/api/me');
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ error: 'unauthenticated' });
  });

  it('CSP : empreintes du script et du style en ligne, rien d’autre, frame-ancestors conservé', async () => {
    const r = await h.req('GET', '/');
    const csp = r.headers.get('content-security-policy') ?? '';
    expect(csp).toMatch(/^default-src 'self'; script-src 'sha256-[A-Za-z0-9+/=]+'; style-src 'sha256-[A-Za-z0-9+/=]+'; /);
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).toContain("frame-ancestors 'self' https://app.orqea.example");
    // Chaque bloc en ligne de la page correspond à son empreinte.
    const { createHash } = await import('node:crypto');
    const hash = (s: string): string => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
    const script = /<script>([\s\S]*?)<\/script>/.exec(r.text)?.[1] ?? '';
    const style = /<style>([\s\S]*?)<\/style>/.exec(r.text)?.[1] ?? '';
    expect(csp).toContain(`script-src ${hash(script)}`);
    expect(csp).toContain(`style-src ${hash(style)}`);
    expect(script).toContain('/api/session');
    expect(script).toContain("'X-Interlude':'1'");
  });
});

describe('pages légales : lisibles sans session', () => {
  it.each(legalPages.map((p) => [p.slug, p.title] as const))('/%s', async (slug, title) => {
    const r = await h.req('GET', `/${slug}`);
    expect(r.status).toBe(200);
    expect(r.text).toContain(`<h1>${title}</h1>`);
    expect(r.text).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(r.text).not.toContain('<script');
    expect(r.text).not.toMatch(GAME_NAMES);
    expect(r.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const csp = r.headers.get('content-security-policy') ?? '';
    expect(csp).toContain('style-src');
  });
});

describe('écran sans session : version anglaise', () => {
  const FRENCH = /[àâçéèêëîïôùûü]|Ouvrir Orqea|s’ouvre depuis|Détendez/;
  /** Texte de l'écran hors attributs de lien et de style (le nom « Français » du lien de bascule est volontaire). */
  const visible = (html: string): string => html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<a [^>]*lang="fr"[^>]*>[\s\S]*?<\/a>/g, '');

  it('?lang=en : écran, bouton, liens et messages du script en anglais, CSP inchangée', async () => {
    const fr = await h.req('GET', '/');
    const r = await h.req('GET', '/?lang=en');
    expect(r.status).toBe(200);
    expect(r.text).toContain('<html lang="en">');
    expect(r.text).toContain('<h1>Interlude opens from Orqea</h1>');
    expect(r.text).toContain('rel="noopener noreferrer">Open Orqea</a>');
    expect(r.text).toContain('href="/mentions-legales?lang=en">Legal notice</a>');
    expect(r.text).toContain('data-invalid="Invalid opening link');
    expect(visible(r.text)).not.toMatch(FRENCH);
    expect(r.text).toContain('href="/?lang=fr"');
    expect(r.headers.get('content-security-policy')).toBe(fr.headers.get('content-security-policy'));
  });

  it('Accept-Language: en-US choisit l’anglais ; ?lang=fr l’emporte ; le défaut reste le français', async () => {
    const en = await h.req('GET', '/', { headers: { 'Accept-Language': 'en-US,en;q=0.9,fr;q=0.8' } });
    expect(en.text).toContain('<html lang="en">');
    const back = await h.req('GET', '/?lang=fr', { headers: { 'Accept-Language': 'en-US' } });
    expect(back.text).toContain('<html lang="fr">');
    expect(back.text).toContain('<h1>Interlude s’ouvre depuis Orqea</h1>');
    const fr = await h.req('GET', '/', { headers: { 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.5' } });
    expect(fr.text).toContain('<html lang="fr">');
    expect((await h.req('GET', '/?lang=de')).text).toContain('<html lang="fr">');
  });

  it('refus sur un autre chemin : 401, écran en anglais', async () => {
    const r = await h.req('GET', '/pausa?lang=en');
    expect(r.status).toBe(401);
    expect(r.text).toContain('Interlude opens from Orqea');
  });

  it.each(legalPages.map((p) => p.slug))('/%s?lang=en : titre et résumé anglais, texte français balisé lang="fr"', async (slug) => {
    const r = await h.req('GET', `/${slug}?lang=en`);
    expect(r.status).toBe(200);
    expect(r.text).toContain('<html lang="en">');
    expect(r.text).toContain('This page is only available in French. Summary in English:');
    expect(r.text).toContain('<div lang="fr">');
    expect(r.text).not.toContain('<script');
    expect(r.text).not.toMatch(GAME_NAMES);
  });

  it('pages légales en français : aucun résumé anglais', async () => {
    const r = await h.req('GET', '/confidentialite');
    expect(r.text).not.toContain('Summary in English');
    expect(r.text).not.toContain('<div lang="fr">');
  });
});

describe('avec session : le front est servi', () => {
  it('/ et les ressources', async () => {
    const r = await h.req('GET', '/', { cookie });
    expect(r.status).toBe(200);
    expect(r.text).toBe('<!doctype html><title>Interlude</title>');
    expect((await h.req('GET', '/assets/app-abcdef12.js', { cookie })).status).toBe(200);
    expect((await h.req('GET', '/confidentialite', { cookie })).status).toBe(200);
  });
});

describe('robots : aucune indexation', () => {
  it('robots.txt interdit tout, avec ou sans session', async () => {
    for (const c of [undefined, cookie]) {
      const r = await h.req('GET', '/robots.txt', c ? { cookie: c } : {});
      expect(r.status).toBe(200);
      expect(r.headers.get('content-type')).toMatch(/^text\/plain/);
      expect(r.text).toBe('User-agent: *\nDisallow: /\n');
    }
  });

  it('X-Robots-Tag: noindex, nofollow sur toute réponse (écran, front, API, health, 404, 405, robots.txt)', async () => {
    const cases: [string, string, string | undefined][] = [
      ['GET', '/', undefined],
      ['GET', '/assets/x.js', undefined],
      ['GET', '/', cookie],
      ['GET', '/nope.js', cookie],
      ['POST', '/', cookie],
      ['GET', '/api/me', undefined],
      ['GET', '/api/me', cookie],
      ['GET', '/health', undefined],
      ['GET', '/robots.txt', undefined],
      ['GET', '/mentions-legales', undefined],
    ];
    for (const [method, route, c] of cases) {
      const r = await h.req(method, route, c ? { cookie: c } : {});
      expect(r.headers.get('x-robots-tag'), `${method} ${route}`).toBe('noindex, nofollow');
    }
  });
});
