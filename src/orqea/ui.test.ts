// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountOrqeaUi } from './ui';
import { setConnection } from './connection';

afterEach(() => {
  setConnection(null);
  document.body.replaceChildren();
});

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
});
