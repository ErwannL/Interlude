// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { CONSENT_CONTENT, buildConsent } from './consent';
import { setLang } from '../i18n';
import { ApiClient, ApiError } from './client';

const handlers = () => ({ onAccept: vi.fn(), onRefuse: vi.fn() });
const text = (nodes: HTMLElement[]): string => nodes.map((n) => n.textContent ?? '').join('\n');
const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('notice de première connexion', () => {
  it('présente les données, la finalité, la conservation, les droits et le lien vers la politique', () => {
    const t = text(buildConsent(handlers()).nodes);
    for (const k of ['identifiant Orqea', 'nom affiché', 'équipe', 'résultats', 'journaux de coups', 'défis', 'messages du fil', 'Finalité', 'Durée de conservation', '12 mois', 'Vos droits', 'Export', 'suppression de votre compte']) {
      expect(t, k).toContain(k);
    }
    const link = buildConsent(handlers()).nodes[1]?.querySelector('a');
    expect(link?.getAttribute('href')).toBe('#/confidentialite');
    expect(CONSENT_CONTENT.privacyLink.label).toMatch(/politique de confidentialité/);
  });

  it('deux boutons « J’accepte » et « Refuser et quitter » qui appellent chacun leur rappel', () => {
    const h = handlers();
    const view = buildConsent(h);
    const buttons = [...(view.nodes[2]?.querySelectorAll('button') ?? [])];
    expect(buttons.map((b) => b.textContent)).toEqual(['J’accepte', 'Refuser et quitter']);
    buttons[0]?.click();
    expect(h.onAccept).toHaveBeenCalledTimes(1);
    expect(h.onRefuse).not.toHaveBeenCalled();
    buttons[1]?.click();
    expect(h.onRefuse).toHaveBeenCalledTimes(1);
  });

  it('setBusy bloque les deux boutons, setStatus annonce un message', () => {
    const view = buildConsent(handlers());
    const buttons = [...(view.nodes[2]?.querySelectorAll('button') ?? [])];
    view.setBusy(true);
    expect(buttons.every((b) => b.disabled)).toBe(true);
    view.setBusy(false);
    expect(buttons.some((b) => b.disabled)).toBe(false);
    view.setStatus('Erreur');
    expect(view.nodes[3]?.getAttribute('role')).toBe('status');
    expect(view.nodes[3]?.textContent).toBe('Erreur');
  });

  it('en français : aucun résumé ni lang ; en anglais : texte français inchangé sous lang="fr" avec résumé anglais', () => {
    const fr = buildConsent(handlers()).nodes[0] as HTMLElement;
    expect(fr.querySelector('.legal-summary')).toBeNull();
    expect(fr.querySelector('[lang]')).toBeNull();
    setLang('en', false);
    try {
      const en = buildConsent(handlers()).nodes[0] as HTMLElement;
      expect(en.querySelector('.legal-summary')?.textContent).toContain('information notice');
      expect(en.querySelector('[lang="fr"]')?.textContent).toBe(fr.textContent);
    } finally {
      setLang('fr', false);
    }
  });

  it('contenu inséré en texte (aucun HTML interprété)', () => {
    const view = buildConsent(handlers(), document, { ...CONSENT_CONTENT, title: '<img src=x onerror=alert(1)>' });
    expect(view.nodes[0]?.querySelector('img')).toBeNull();
  });
});

describe('client : consentement', () => {
  it('acceptConsent envoie la version avec X-Interlude et lit la réponse', async () => {
    const f = vi.fn().mockResolvedValue(json(200, { consent: { version: 1, accepted: true } }));
    const c = new ApiClient({ fetch: f as unknown as typeof fetch });
    await expect(c.acceptConsent(1)).resolves.toEqual({ version: 1, accepted: true });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/consent');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"version":1}');
    expect((init.headers as Record<string, string>)['X-Interlude']).toBe('1');
  });

  it('un 403 consent_required prévient l’application, un autre 403 non', async () => {
    const onConsentRequired = vi.fn();
    const f = vi.fn().mockResolvedValueOnce(json(403, { error: 'consent_required' })).mockResolvedValueOnce(json(403, { error: 'csrf' }));
    const c = new ApiClient({ fetch: f as unknown as typeof fetch, onConsentRequired });
    await expect(c.startPuzzle('entracte')).rejects.toMatchObject({ status: 403, code: 'consent_required' });
    expect(onConsentRequired).toHaveBeenCalledTimes(1);
    await expect(c.startPuzzle('entracte')).rejects.toBeInstanceOf(ApiError);
    expect(onConsentRequired).toHaveBeenCalledTimes(1);
  });

  it('me() exige le champ consent', async () => {
    const base = { user: { id: 'u', displayName: 'A' }, team: { id: 't', name: 'E' } };
    const f = vi.fn().mockResolvedValueOnce(json(200, base)).mockResolvedValueOnce(json(200, { ...base, consent: { version: 1, accepted: false } }));
    const c = new ApiClient({ fetch: f as unknown as typeof fetch });
    await expect(c.me()).rejects.toMatchObject({ code: 'invalid_response' });
    await expect(c.me()).resolves.toMatchObject({ consent: { version: 1, accepted: false } });
  });
});
