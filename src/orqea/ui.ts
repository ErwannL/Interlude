/** Interface Orqea : statut de connexion, overlay de progression des agents, toasts. */
import type { AgentProgressMessage, TaskDoneMessage } from './protocol';
import { type OrqeaSession, getSession, onSessionChange } from './session';

type Task = AgentProgressMessage['tasks'][number];

const TOAST_MS = 6000;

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
  toast(msg: TaskDoneMessage): void;
  destroy(): void;
}

/** Monte l'UI hors de `#app` (uniquement une fois connecté : aucun nœud en mode invité) (elle survit aux changements d'écran). Les textes distants passent par textContent. */
export function mountOrqeaUi(host: HTMLElement = document.body, onNotify?: () => void): OrqeaUi {
  const status = el('p', { className: 'orqea-status', hidden: true });
  const header = el('header', { className: 'site-header' }, status);
  document.body.insertBefore(header, document.body.querySelector('main'));

  const list = el('ul', { className: 'orqea-tasks' });
  const summary = el('span', { className: 'orqea-summary' });
  const live = el('div', { className: 'orqea-live' }, summary, list);
  live.setAttribute('aria-live', 'polite');
  const toggle = el('button', { type: 'button', className: 'btn orqea-toggle' }, 'Agents Orqea');
  toggle.setAttribute('aria-expanded', 'true');
  const overlay = el('aside', { className: 'orqea-overlay', hidden: true }, toggle, live);
  overlay.setAttribute('aria-label', 'Progression des agents Orqea');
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
      ...tasks.map((t) => {
        const bar = el('progress', { max: 1, value: t.progress });
        const pct = Math.round(t.progress * 100);
        bar.setAttribute('aria-label', `${t.title} : ${pct} %`);
        bar.textContent = `${pct} %`;
        return el('li', {}, el('span', { className: 'orqea-task-title' }, t.title), bar);
      }),
    );
    summary.textContent = tasks.length === 0 ? 'Aucune tâche en cours' : `${tasks.length} tâche${tasks.length > 1 ? 's' : ''} en cours`;
    overlay.hidden = false;
  };

  const onSession = (s: OrqeaSession | null): void => {
    status.hidden = s === null;
    status.textContent = s ? `Connecté via Orqea : ${s.user.displayName}` : '';
    if (!s) {
      overlay.hidden = true;
      list.replaceChildren();
    }
  };
  const unsubscribe = onSessionChange(onSession);
  onSession(getSession());

  return {
    setProgress,
    toast(msg) {
      const node = el('div', { className: 'orqea-toast' }, `Tâche terminée : ${msg.title}`);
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
      for (const t of timers) window.clearTimeout(t);
      header.remove();
      overlay.remove();
      toasts.remove();
    },
  };
}
