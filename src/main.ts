import './style.css';
import type { AnyGame, GameInstance } from './core/game';
import { games } from './games';
import { copyText, formatResult } from './core/result';
import { dailySeed, createRng, dayKey } from './core/seed';
import {
  defaultStore,
  getStreak,
  loadProgress,
  recordSolvedDay,
  saveProgress,
} from './core/storage';
import { createProgressSession } from './core/session';
import { createTimer, formatDuration } from './core/timer';

const root = document.getElementById('app');
if (!root) throw new Error('#app introuvable');
const app: HTMLElement = root;

const store = defaultStore();
const today = dayKey();
let cleanup: (() => void) | null = null;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function render(...nodes: Node[]): void {
  cleanup?.();
  cleanup = null;
  app.replaceChildren(...nodes);
  app.focus();
}

function showHome(): void {
  const streak = getStreak(today, store);
  const list = el('ul', { className: 'game-list' });
  for (const game of games) {
    const progress = loadProgress(game.id, today, store);
    const card = el(
      'button',
      { type: 'button', className: 'btn game-card' },
      el('span', { className: 'icon', ariaHidden: 'true' }, game.icon),
      el('span', {}, game.name),
    );
    const finished = progress?.solved === true || progress?.failed === true;
    if (progress?.solved) {
      card.append(el('span', { className: 'done' }, `✓ ${formatDuration(progress.timeMs)}`));
    } else if (progress?.failed) {
      card.append(el('span', { className: 'done' }, '✕'));
    }
    card.addEventListener('click', () => (finished ? showResult(game) : startGame(game)));
    list.append(el('li', {}, card));
  }
  render(
    el('h1', {}, 'Interlude'),
    el('p', { className: 'tagline' }, 'Détendez-vous pendant que vos agents traitent vos tâches.'),
    el('p', { className: 'muted' }, `${today}${streak > 0 ? ` · 🔥 ${streak}` : ''}`),
    list,
  );
}

function startGame(game: AnyGame): void {
  const saved = loadProgress(game.id, today, store);
  if (saved?.solved || saved?.failed) {
    showResult(game);
    return;
  }
  const puzzle: unknown = game.generate(createRng(dailySeed(game.id, today)));
  let moves = saved?.moves ?? 0;
  const timer = createTimer(undefined, saved?.timeMs ?? 0);
  timer.start();

  const timerEl = el('span', { className: 'timer', role: 'timer' }, formatDuration(timer.elapsed()));
  const back = el('button', { type: 'button', className: 'btn' }, '← Accueil');
  const stage = el('div', { className: 'stage' });
  const session = createProgressSession(saved);
  const persist = (solved = false, failed = false): void => {
    saveProgress(game.id, today, session.snapshot(timer.elapsed(), moves, solved, failed), store);
  };

  let instance: GameInstance | null = null;
  const tick = window.setInterval(() => {
    timerEl.textContent = formatDuration(timer.elapsed());
  }, 500);
  const onVisibility = (): void => {
    if (document.hidden) {
      timer.pause();
      persist();
    } else if (!timer.isRunning()) timer.resume();
  };
  document.addEventListener('visibilitychange', onVisibility);
  let resultTimer: number | undefined;
  const stop = (): void => {
    window.clearInterval(tick);
    window.clearTimeout(resultTimer);
    document.removeEventListener('visibilitychange', onVisibility);
    instance?.destroy();
  };

  back.addEventListener('click', () => {
    timer.pause();
    persist();
    showHome();
  });

  render(
    el('div', { className: 'bar' }, back, timerEl),
    el('h1', {}, `${game.icon} ${game.name}`),
    stage,
  );
  cleanup = stop;

  instance = game.mount(
    stage,
    puzzle,
    {
      onMove: () => {
        moves += 1;
      },
      onState: (state) => {
        session.setState(state);
        persist();
      },
      onSolved: () => {
        const timeMs = timer.stop();
        timerEl.textContent = formatDuration(timeMs);
        persist(true);
        recordSolvedDay(today, store);
        resultTimer = window.setTimeout(() => showResult(game, { failed: false, timeMs }), 600);
      },
      onFailed: () => {
        const timeMs = timer.stop();
        timerEl.textContent = formatDuration(timeMs);
        persist(false, true);
        resultTimer = window.setTimeout(() => showResult(game, { failed: true, timeMs }), 2500);
      },
    },
    saved?.state === undefined ? undefined : { resume: saved.state },
  );
}

/** `outcome` : issue courante connue de l'appelant ; à défaut, relue depuis le stockage. */
function showResult(game: AnyGame, outcome?: { failed: boolean; timeMs: number }): void {
  const progress = loadProgress(game.id, today, store);
  const failed = outcome ? outcome.failed : progress?.failed === true && !progress.solved;
  const text = formatResult({
    gameName: game.name,
    day: today,
    timeMs: outcome ? outcome.timeMs : (progress?.timeMs ?? 0),
    streak: getStreak(today, store),
    failed,
  });
  const status = el('p', { role: 'status' });
  const copy = el('button', { type: 'button', className: 'btn primary' }, 'Copier le résultat');
  copy.addEventListener('click', () => {
    void copyText(text).then((method) => {
      status.textContent = method === 'failed' ? 'Copie impossible, sélectionnez le texte.' : 'Résultat copié !';
    });
  });
  const home = el('button', { type: 'button', className: 'btn' }, 'Retour à l’accueil');
  home.addEventListener('click', showHome);
  render(
    el('h1', {}, failed ? `${game.icon} Raté…` : `${game.icon} Bravo !`),
    el('p', { className: 'result-text' }, text),
    el('div', { className: 'actions' }, copy, home),
    status,
  );
}

showHome();
