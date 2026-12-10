// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOTIFY_KEY, createNotifier } from './notifications';
import { mountOrqeaUi } from './ui';
import { setPageTitle } from '../ui/title';

class MemStore {
  m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
}

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}

function fakeApi(permission: NotificationPermission, result: NotificationPermission = 'granted') {
  const instances: { title: string; options?: NotificationOptions; onclick: (() => void) | null; close: ReturnType<typeof vi.fn> }[] = [];
  const api = class {
    static permission = permission;
    static requestPermission = vi.fn(async () => {
      api.permission = result;
      return result;
    });
    onclick: (() => void) | null = null;
    close = vi.fn();
    constructor(
      public title: string,
      public options?: NotificationOptions,
    ) {
      instances.push(this);
    }
  };
  return { api: api as unknown as typeof Notification, instances, request: api.requestPermission };
}

afterEach(() => {
  setHidden(false);
  setPageTitle();
  document.body.replaceChildren();
});

describe('notifications système', () => {
  it('ne demande la permission qu’à enable(), et mémorise le choix', async () => {
    const store = new MemStore();
    const { api, request } = fakeApi('default');
    const n = createNotifier({ store, api });
    expect(request).not.toHaveBeenCalled();
    expect(n.state()).toBe('off');
    expect(await n.enable()).toBe('on');
    expect(request).toHaveBeenCalledOnce();
    expect(store.getItem(NOTIFY_KEY)).toBe('on');
    n.disable();
    expect(store.getItem(NOTIFY_KEY)).toBe('off');
    expect(n.state()).toBe('off');
    n.destroy();
  });

  it('permission refusée : état denied, rien n’est activé', async () => {
    const store = new MemStore();
    const { api } = fakeApi('default', 'denied');
    const n = createNotifier({ store, api });
    expect(await n.enable()).toBe('denied');
    expect(store.getItem(NOTIFY_KEY)).toBe('off');
    n.destroy();
  });

  it('API absente : unsupported, aucune erreur, la pastille du titre fonctionne quand même', async () => {
    const n = createNotifier({ store: new MemStore(), api: undefined });
    expect(n.state()).toBe('unsupported');
    expect(await n.enable()).toBe('unsupported');
    setHidden(true);
    expect(() => n.taskDone('A')).not.toThrow();
    expect(document.title).toBe('(1) Interlude');
    n.destroy();
  });

  it('notifie seulement onglet caché ; le clic remet le focus', async () => {
    const { api, instances } = fakeApi('default');
    const win = { focus: vi.fn() };
    const n = createNotifier({ store: new MemStore(), api, win });
    await n.enable();
    n.taskDone('Visible');
    expect(instances).toHaveLength(0);
    expect(document.title).toBe('Interlude');
    setHidden(true);
    n.taskDone('Rapport');
    expect(instances).toHaveLength(1);
    expect(instances[0]?.options?.body).toBe('Tâche terminée : Rapport');
    instances[0]?.onclick?.();
    expect(win.focus).toHaveBeenCalledOnce();
    expect(instances[0]?.close).toHaveBeenCalledOnce();
    n.destroy();
  });

  it('pas de notification système si non activée, mais pastille de titre ; effacée au retour', () => {
    const { api, instances } = fakeApi('granted');
    const n = createNotifier({ store: new MemStore(), api });
    setHidden(true);
    n.taskDone('A');
    n.taskDone('B');
    expect(instances).toHaveLength(0);
    expect(document.title).toBe('(2) Interlude');
    setPageTitle('Pausa');
    expect(document.title).toBe('(2) Pausa · Interlude');
    setHidden(false);
    expect(document.title).toBe('Pausa · Interlude');
    n.destroy();
  });

  it('un constructeur qui lève ne casse rien', async () => {
    const { api } = fakeApi('granted');
    const Throwing = Object.assign(
      function () {
        throw new Error('Illegal constructor');
      },
      { permission: 'granted', requestPermission: async () => 'granted' },
    ) as unknown as typeof Notification;
    void api;
    const store = new MemStore();
    store.setItem(NOTIFY_KEY, 'on');
    const n = createNotifier({ store, api: Throwing });
    setHidden(true);
    expect(() => n.taskDone('A')).not.toThrow();
    n.destroy();
  });
});

describe('réglage dans l’overlay', () => {
  it('case à cocher : clic = permission demandée ; masquée si non supporté ; désactivée si refusée', async () => {
    const { api, request } = fakeApi('default');
    const n = createNotifier({ store: new MemStore(), api });
    const ui = mountOrqeaUi(document.body, undefined, n);
    const box = document.querySelector<HTMLInputElement>('#orqea-notify');
    expect(box?.checked).toBe(false);
    expect(request).not.toHaveBeenCalled();
    box?.click();
    await vi.waitFor(() => expect(box?.checked).toBe(true));
    expect(request).toHaveBeenCalledOnce();
    ui.destroy();
    n.destroy();

    const un = createNotifier({ store: new MemStore(), api: undefined });
    const ui2 = mountOrqeaUi(document.body, undefined, un);
    expect(document.querySelector<HTMLElement>('.orqea-notify')?.hidden).toBe(true);
    ui2.destroy();
    un.destroy();

    const dn = createNotifier({ store: new MemStore(), api: fakeApi('denied').api });
    const ui3 = mountOrqeaUi(document.body, undefined, dn);
    expect(document.querySelector<HTMLInputElement>('#orqea-notify')?.disabled).toBe(true);
    expect(document.querySelector('.orqea-notify-hint')?.textContent).toContain('bloquées');
    ui3.destroy();
    dn.destroy();
  });

  it('toast() relaie la fin de tâche au notifier', () => {
    const taskDone = vi.fn();
    const ui = mountOrqeaUi(document.body, undefined, {
      state: () => 'on',
      enable: async () => 'on',
      disable: () => undefined,
      taskDone,
      subscribe: () => () => undefined,
      destroy: () => undefined,
    });
    ui.toast({ title: 'X' });
    expect(taskDone).toHaveBeenCalledWith('X');
    ui.destroy();
  });
});
