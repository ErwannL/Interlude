// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountOrqeaUi } from './ui';
import { setConnection } from './connection';

afterEach(() => {
  setConnection(null);
  document.body.replaceChildren();
});

function stubMatchMedia(matches: boolean): void {
  window.matchMedia = ((q: string) => ({ matches, media: q })) as typeof window.matchMedia;
}

describe('UI Orqea', () => {
  it('affiche le statut connecté puis le retire (déconnexion)', () => {
    document.body.append(document.createElement('main'));
    const ui = mountOrqeaUi();
    const status = document.querySelector<HTMLElement>('.orqea-status');
    expect(status?.hidden).toBe(true);
    setConnection({ kind: 'server', user: { id: 'u', displayName: '<b>Alice</b>' }, team: { id: 't', name: 'E' }, consent: { version: 1, accepted: true } });
    expect(status?.hidden).toBe(false);
    expect(status?.textContent).toBe('Connecté via Orqea : <b>Alice</b>');
    expect(status?.querySelector('b')).toBeNull();
    setConnection(null);
    expect(status?.hidden).toBe(true);
    ui.destroy();
  });

  it('affiche la progression et une notification aria-live', () => {
    const notify = vi.fn();
    const ui = mountOrqeaUi(document.body, notify);
    ui.setProgress([{ id: 'a', title: 'Tâche A', progress: 0.5 }]);
    expect(document.querySelector<HTMLElement>('.orqea-overlay')?.hidden).toBe(false);
    expect(document.querySelector('progress')?.value).toBe(0.5);
    expect(document.querySelector('[aria-live="polite"]')).not.toBeNull();
    ui.toast({ title: 'Tâche A' });
    expect(document.querySelector('.orqea-toasts')?.textContent).toContain('Tâche terminée : Tâche A');
    expect(notify).toHaveBeenCalledOnce();
    ui.destroy();
  });

  it('petit écran : panneau des agents replié au départ, résumé visible, dépliable au clavier', () => {
    stubMatchMedia(true);
    const ui = mountOrqeaUi();
    ui.setProgress([{ id: 'a', title: 'Tâche A', progress: 0.5 }, { id: 'b', title: 'Tâche B', progress: 0.1 }]);
    const toggle = document.querySelector<HTMLButtonElement>('.orqea-toggle')!;
    const live = document.querySelector<HTMLElement>('.orqea-live')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(live.hidden).toBe(true);
    expect(toggle.textContent).toBe('Agents Orqea');
    expect(document.querySelector('.orqea-summary')?.textContent).toBe('2 tâches en cours');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(live.hidden).toBe(false);
    ui.destroy();
  });

  it('grand écran : panneau déplié au départ', () => {
    stubMatchMedia(false);
    const ui = mountOrqeaUi();
    expect(document.querySelector('.orqea-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector<HTMLElement>('.orqea-live')?.hidden).toBe(false);
    ui.destroy();
  });
});
