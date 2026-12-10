/**
 * Notifications système (API Notification) pour les fins de tâche, en option : l'utilisateur les active
 * lui-même (la permission n'est demandée qu'à ce clic). Aussi : pastille « (n) » dans le titre tant que
 * des fins de tâche n'ont pas été vues. Tout se dégrade sans erreur si l'API est absente ou refusée.
 */
import { requestNotificationPermission } from '../core/compat';
import { t } from '../i18n';
import { type KeyValueStore, defaultStore } from '../core/storage';
import { APP_TITLE, setTitleBadge } from '../ui/title';

export const NOTIFY_KEY = 'interlude:v1:notify';

export type NotifyState = 'unsupported' | 'denied' | 'off' | 'on';

type NotificationApi = Pick<typeof Notification, 'permission' | 'requestPermission'> & {
  new (title: string, options?: NotificationOptions): Notification;
};

export interface OrqeaNotifier {
  /** unsupported : API absente ; denied : refusée dans le navigateur ; off / on : choix de l'utilisateur. */
  state(): NotifyState;
  /** À appeler depuis un clic : demande la permission si besoin. Renvoie l'état obtenu. */
  enable(): Promise<NotifyState>;
  disable(): void;
  /** Une tâche vient de se terminer. */
  taskDone(title: string): void;
  /** Un état change (pour redessiner le réglage). */
  subscribe(cb: () => void): () => void;
  destroy(): void;
}

export interface NotifierOptions {
  store?: KeyValueStore;
  api?: NotificationApi | undefined;
  doc?: Document;
  win?: Pick<Window, 'focus'>;
}

const defaultApi = (): NotificationApi | undefined =>
  (globalThis as { Notification?: NotificationApi }).Notification;

export function createNotifier(o: NotifierOptions = {}): OrqeaNotifier {
  const store = o.store ?? defaultStore();
  const doc = o.doc ?? document;
  const win = o.win ?? window;
  const api = 'api' in o ? o.api : defaultApi();
  const listeners = new Set<() => void>();
  let unseen = 0;

  const wanted = (): boolean => {
    try {
      return store.getItem(NOTIFY_KEY) === 'on';
    } catch {
      return false;
    }
  };
  const remember = (on: boolean): void => {
    try {
      store.setItem(NOTIFY_KEY, on ? 'on' : 'off');
    } catch {
      /* stockage indisponible : choix non persisté */
    }
  };
  const emit = (): void => listeners.forEach((cb) => cb());

  const state = (): NotifyState => {
    if (!api) return 'unsupported';
    if (api.permission === 'denied') return 'denied';
    return wanted() && api.permission === 'granted' ? 'on' : 'off';
  };

  const onVisibility = (): void => {
    if (doc.hidden) return;
    unseen = 0;
    setTitleBadge(0, doc);
  };
  doc.addEventListener('visibilitychange', onVisibility);

  return {
    state,
    async enable() {
      if (!api) return 'unsupported';
      try {
        const permission = api.permission === 'default' ? await requestNotificationPermission(api) : api.permission;
        remember(permission === 'granted');
      } catch {
        remember(false);
      }
      emit();
      return state();
    },
    disable() {
      remember(false);
      emit();
    },
    taskDone(title) {
      if (!doc.hidden) return;
      unseen += 1;
      setTitleBadge(unseen, doc);
      if (!api || state() !== 'on') return;
      try {
        const n = new api(APP_TITLE, { body: t('orqea.done', { title }), tag: 'interlude-task-done' });
        n.onclick = () => {
          win.focus();
          n.close();
        };
      } catch {
        /* constructeur refusé (certains mobiles exigent un service worker) : la pastille suffit */
      }
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    destroy() {
      doc.removeEventListener('visibilitychange', onVisibility);
      unseen = 0;
      setTitleBadge(0, doc);
      listeners.clear();
    },
  };
}
