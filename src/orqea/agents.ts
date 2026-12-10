/**
 * Interrogation périodique de GET /api/agents : alimente l'overlay de progression et les toasts.
 * En pause quand l'onglet est caché, arrêtée définitivement sur 401.
 */
import { ApiError, type AgentsSnapshot } from './client';

export interface Visibility {
  hidden(): boolean;
  /** Appelle `cb` quand la visibilité change ; renvoie la désinscription. */
  subscribe(cb: () => void): () => void;
}

export const documentVisibility: Visibility = {
  hidden: () => document.hidden,
  subscribe: (cb) => {
    document.addEventListener('visibilitychange', cb);
    return () => document.removeEventListener('visibilitychange', cb);
  },
};

export interface AgentsPollerOptions {
  fetchAgents(): Promise<AgentsSnapshot>;
  onTasks(tasks: AgentsSnapshot['tasks']): void;
  /** Une tâche passée dans `done` : appelé une seule fois par `taskId`. */
  onDone(done: { taskId: string; title: string }): void;
  intervalMs: number;
  visibility?: Visibility;
  /** Si vrai, on continue d'interroger même onglet caché (notifications système activées). */
  keepPollingHidden?: () => boolean;
}

export interface AgentsPoller {
  stop(): void;
}

/**
 * Le premier relevé sert de référence : les tâches déjà terminées à l'ouverture d'Interlude
 * ne déclenchent pas de toast (seules les fins observées ensuite en déclenchent).
 */
export function startAgentsPoller(o: AgentsPollerOptions): AgentsPoller {
  const visibility = o.visibility ?? documentVisibility;
  const paused = (): boolean => visibility.hidden() && !o.keepPollingHidden?.();
  const seen = new Set<string>();
  let first = true;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight = false;

  const schedule = (): void => {
    clearTimeout(timer);
    timer = undefined;
    if (stopped || paused()) return;
    timer = setTimeout(() => void poll(), o.intervalMs);
  };

  const poll = async (): Promise<void> => {
    if (stopped || inFlight || paused()) return;
    inFlight = true;
    try {
      const snap = await o.fetchAgents();
      if (stopped) return;
      o.onTasks(snap.tasks);
      for (const d of snap.done) {
        if (seen.has(d.taskId)) continue;
        seen.add(d.taskId);
        if (!first) o.onDone({ taskId: d.taskId, title: d.title });
      }
      first = false;
    } catch (e) {
      // 401 : session terminée, on arrête pour de bon. Autres erreurs (502, réseau) : on réessaie au prochain tour.
      if (e instanceof ApiError && e.status === 401) stopped = true;
    } finally {
      inFlight = false;
      schedule();
    }
  };

  const unsubscribe = visibility.subscribe(() => {
    if (stopped) return;
    if (paused()) {
      clearTimeout(timer);
      timer = undefined;
    } else {
      clearTimeout(timer);
      void poll();
    }
  });
  void poll();

  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
    },
  };
}
