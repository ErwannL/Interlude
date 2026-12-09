/** Interface Orqea : statut de connexion, overlay de progression des agents, toasts. */
import { t, tn } from '../i18n';
import { type Connection, getConnection, onConnectionChange } from './connection';

interface Task {
  id: string;
  title: string;
  progress: number;
}

const TOAST_MS = 6000;
/** Écrans étroits : panneau des agents replié au départ. */
const COMPACT_QUERY = '(max-width: 40rem)';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export interface OrqeaUi {
  setProgress(tasks: readonly Task[]): void;
  toast(msg: { title: string }): void;
  destroy(): void;
}

/** Monte l'UI hors de `#app` (uniquement une fois connecté) (elle survit aux changements d'écran). Les textes distants passent par textContent. */
export function mountOrqeaUi(host: HTMLElement = document.body, onNotify?: () => void): OrqeaUi {
  const status = el('p', { className: 'orqea-status', hidden: true });
  const header = el('header', { className: 'site-header' }, status);
  document.body.insertBefore(header, document.body.querySelector('main'));

  const list = el('ul', { className: 'orqea-tasks' });
  const summary = el('span', { className: 'orqea-summary' });
  summary.setAttribute('aria-live', 'polite');
  const live = el('div', { className: 'orqea-live' }, list);
  live.setAttribute('aria-live', 'polite');
  const toggle = el('button', { type: 'button', className: 'btn orqea-toggle' }, t('orqea.agents'));
  // Petit écran : replié par défaut (une ligne compacte). Le panneau est dans le flux de la page, sous le jeu :
  // il ne recouvre jamais la zone de jeu (voir style.css pour les grands écrans).
  const compact = typeof window.matchMedia === 'function' && window.matchMedia(COMPACT_QUERY).matches;
  toggle.setAttribute('aria-expanded', String(!compact));
  live.hidden = compact;
  const head = el('div', { className: 'orqea-head' }, toggle, summary);
  const overlay = el('aside', { className: 'orqea-overlay', hidden: true }, head, live);
  overlay.setAttribute('aria-label', t('orqea.overlay'));
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    live.hidden = !open;
  });

  const toasts = el('div', { className: 'orqea-toasts' });
  toasts.setAttribute('aria-live', 'polite');
  host.append(overlay, toasts);

  const timers = new Set<number>();

  const setProgress = (tasks: readonly Task[]): void => {
    list.replaceChildren(
      ...tasks.map((task) => {
        const bar = el('progress', { max: 1, value: task.progress });
        const pct = Math.round(task.progress * 100);
        bar.setAttribute('aria-label', t('orqea.progress', { title: task.title, pct }));
        bar.textContent = `${pct} %`;
        return el('li', {}, el('span', { className: 'orqea-task-title' }, task.title), bar);
      }),
    );
    summary.textContent = tasks.length === 0 ? t('orqea.none') : tn('orqea.tasks', tasks.length);
    overlay.hidden = false;
  };

  const onSession = (s: Connection | null): void => {
    status.hidden = s === null;
    status.textContent = s ? t('orqea.connected', { name: s.user.displayName }) : '';
    if (!s) {
      overlay.hidden = true;
      list.replaceChildren();
    }
  };
  const unsubscribe = onConnectionChange(onSession);
  onSession(getConnection());

  return {
    setProgress,
    toast(msg) {
      const node = el('div', { className: 'orqea-toast' }, t('orqea.done', { title: msg.title }));
      toasts.append(node);
      const id = window.setTimeout(() => {
        node.remove();
        timers.delete(id);
      }, TOAST_MS);
      timers.add(id);
      onNotify?.();
    },
    destroy() {
      unsubscribe();
      for (const id of timers) window.clearTimeout(id);
      header.remove();
      overlay.remove();
      toasts.remove();
    },
  };
}
