import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { COOKIE_NAME } from '../src/app.js';
import { SECRET, startHarness, type Harness } from './harness.js';

const CSP =
  "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self' https://app.orqea.example";

let h: Harness;
let cookie: string;

beforeAll(async () => {
  h = await startHarness({ cookieSecure: true });
  cookie = await h.login('tok-alice');
});
afterAll(async () => {
  await h.close();
});

function expectCommonHeaders(headers: Headers, csp: string = CSP): void {
  expect(headers.get('content-security-policy')).toBe(csp);
  expect(headers.get('x-content-type-options')).toBe('nosniff');
  expect(headers.get('referrer-policy')).toBe('no-referrer');
  expect(headers.get('permissions-policy')).toBe('camera=(), microphone=(), geolocation=()');
  // HSTS appartient au reverse proxy TLS (README, « Reverse proxy »), pas à l'application.
  expect(headers.get('strict-transport-security')).toBeNull();
}

describe('en-têtes de sécurité posés par l\'application', () => {
  it('page HTML', async () => {
    const r = await h.req('GET', '/', { cookie });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/^text\/html/);
    expectCommonHeaders(r.headers);
  });

  it('ressource statique (JS immuable)', async () => {
    const r = await h.req('GET', '/assets/app-abcdef12.js', { cookie });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/^text\/javascript/);
    expectCommonHeaders(r.headers);
  });

  it('réponse statique 404', async () => {
    const r = await h.req('GET', '/absent.css', { cookie });
    expect(r.status).toBe(404);
    expectCommonHeaders(r.headers);
  });

  it('API : réponse authentifiée, erreur 401, erreur 400, /health', async () => {
    for (const [route, cookieValue, status] of [
      ['/api/me', cookie, 200],
      ['/api/me', undefined, 401],
      ['/api/challenges?limit=0', cookie, 400],
      ['/api/inconnu', cookie, 404],
      ['/health', undefined, 200],
    ] as const) {
      const r = await h.req('GET', route, cookieValue ? { cookie: cookieValue } : {});
      expect(r.status, route).toBe(status);
      expectCommonHeaders(r.headers);
      expect(r.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('frame-ancestors suit la configuration (défaut \'self\')', async () => {
    const lone = await startHarness({ frameAncestors: "'self'" });
    try {
      const r = await lone.req('GET', '/', { cookie: await lone.login('tok-alice') });
      expect(r.headers.get('content-security-policy')).toBe(CSP.replace("frame-ancestors 'self' https://app.orqea.example", "frame-ancestors 'self'"));
    } finally {
      await lone.close();
    }
    const multi = await startHarness({ frameAncestors: 'https://a.example https://b.example' });
    try {
      const r = await multi.req('GET', '/assets/app-abcdef12.js', { cookie: await multi.login('tok-alice') });
      expect(r.headers.get('content-security-policy')).toMatch(/; frame-ancestors https:\/\/a\.example https:\/\/b\.example$/);
    } finally {
      await multi.close();
    }
  });
});

describe('cookie de session', () => {
  const env = { SESSION_SECRET: SECRET, ORQEA_API_URL: 'http://127.0.0.1:1' };

  it('COOKIE_SECURE vaut true par défaut', () => {
    expect(loadConfig(env).cookieSecure).toBe(true);
    expect(loadConfig({ ...env, COOKIE_SECURE: 'false' }).cookieSecure).toBe(false);
  });

  it('attributs à la connexion : HttpOnly, SameSite=Strict, Secure, Path=/, Max-Age 12 h, sans Expires', async () => {
    const r = await h.req('POST', '/api/session', { body: { orqeaToken: 'tok-bob' } });
    expect(r.status).toBe(201);
    const raw = r.headers.get('set-cookie') ?? '';
    const [pair, ...attrs] = raw.split('; ');
    expect(pair).toMatch(new RegExp(`^${COOKIE_NAME}=[A-Za-z0-9_-]{43}$`));
    expect(attrs).toEqual(['HttpOnly', 'SameSite=Strict', 'Path=/', 'Max-Age=43200', 'Secure']);
    expect(raw).not.toMatch(/expires=/i);
    expect(12 * 3600).toBe(43200);
    expectCommonHeaders(r.headers);
  });

  it('sans Secure quand COOKIE_SECURE=false', async () => {
    const plain = await startHarness({ cookieSecure: false });
    try {
      const r = await plain.req('POST', '/api/session', { body: { orqeaToken: 'tok-alice' } });
      const attrs = (r.headers.get('set-cookie') ?? '').split('; ').slice(1);
      expect(attrs).toEqual(['HttpOnly', 'SameSite=Strict', 'Path=/', 'Max-Age=43200']);
    } finally {
      await plain.close();
    }
  });

  it('expiration côté serveur au bout de 12 h', async () => {
    const t0 = h.clock.t;
    const c = await h.login('tok-carol');
    expect((await h.req('GET', '/api/me', { cookie: c })).status).toBe(200);
    h.clock.t = t0 + 12 * 3_600_000 - 1000;
    expect((await h.req('GET', '/api/me', { cookie: c })).status).toBe(200);
    h.clock.t = t0 + 12 * 3_600_000 + 1000;
    expect((await h.req('GET', '/api/me', { cookie: c })).status).toBe(401);
    h.clock.t = t0;
  });

  it('déconnexion : cookie vidé avec les mêmes attributs et Max-Age=0', async () => {
    const r = await h.req('DELETE', '/api/session', { cookie });
    expect(r.status).toBe(204);
    expect(r.headers.get('set-cookie')).toBe(`${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0; Secure`);
    expectCommonHeaders(r.headers);
  });
});
