import './theme.css';
import './style.css';
import type { AnyGame, GameInstance } from './core/game';
import { games } from './games';
import { formatNextSwitch } from './core/day-change';
import { copyText, formatResult } from './core/result';
import { dailySeed, createRng, dayKey } from './core/seed';
import {
  defaultStore,
  getStreak,
  loadProgress,
  loadSolution,
  recordSolvedDay,
  saveSolution,
  saveProgress,
} from './core/storage';
import { watchGameFinished } from './core/crosstab';
import { watchStorage } from './core/sync';
import { createProgressSession } from './core/session';
import { createTimer, formatDuration } from './core/timer';
import { isSoundEnabled, playSound, setSoundEnabled } from './core/sound';
import { gameIcon, logo } from './ui/icons';
import { findLegal, legalPages } from './ui/legal';
import { startAgentsPoller, type AgentsPoller } from './orqea/agents';
import { api } from './orqea/api';
import { TAGLINE, buildGate, buildPresentation } from './orqea/gate';
import { buildConsent } from './orqea/consent';
import { beginPuzzle } from './orqea/puzzle-start';
import { getParentWindow, parseAllowedOrigins, startBridge } from './orqea/bridge';
import { type Connection, getConnection, hasServerSession, onConnectionChange, setConnection } from './orqea/connection';
import { parseMode, parsePollMs } from './orqea/mode';
import { onSessionChange } from './orqea/session';
import { takeTokenFromUrl } from './orqea/token';
import { type OrqeaUi, mountOrqeaUi } from './orqea/ui';
import { resultSocialBlock, showChallengeScreen, showTeamScreen, type SocialContext } from './social/ui';
import { CHALLENGE_PREFIX } from './social/challenge';
import { eraseData } from './social/data';
import { defaultFullStore } from './social/store';

const root = document.getElementById('app');
if (!root) throw new Error('#app introuvable');
const app: HTMLElement = root;

const store = defaultStore();
const today = dayKey();
let cleanup: (() => void) | null = null;
let homeShown = false;
/** Jeu actuellement ouvert : son départ est (re)déclaré au serveur dès qu'une session serveur apparaît. */
let playingGameId: string | null = null;
/** Compte Orqea obligatoire : `pending` tant que la session n'est pas résolue, `consent` tant que la notice d'information n'est pas acceptée, `out` sans session (aucun jeu, aucune API). */
let authState: 'pending' | 'consent' | 'in' | 'out' = 'pending';
const OWNER_KEY = 'interlude:v1:owner';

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
  homeShown = false;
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
      gameIcon(game.id),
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
  const about = buildPresentation(games, document, gameIcon);
  render(
    soundToggle(),
    el('div', { className: 'hero' }, logo(), el('h1', {}, 'Interlude')),
    el('p', { className: 'tagline lead' }, 'Détendez-vous pendant que vos agents traitent vos tâches.'),
    el(
      'p',
      {},
      'Un puzzle par jeu et par jour, identique pour toute l’équipe, à résoudre en 2 à 5 minutes. Votre classement d’équipe se base sur votre compte Orqea.',
    ),
    el('p', { className: 'muted' }, `${today}${streak > 0 ? ` · 🔥 ${streak}` : ''}`),
    el('h2', {}, 'Les jeux du jour'),
    list,
    ...(about ? [el('details', { className: 'about' }, el('summary', {}, 'À propos d’Interlude'), about)] : []),
    el('p', {}, el('a', { href: '#/equipe', className: 'btn' }, 'Équipe')),
    footer(),
  );
  homeShown = true;
}

function soundToggle(): HTMLElement {
  const btn = el('button', { type: 'button', className: 'btn' });
  const sync = (): void => {
    const on = isSoundEnabled(store);
    btn.textContent = on ? 'Sons : activés' : 'Sons : désactivés';
    btn.setAttribute('aria-pressed', String(on));
  };
  btn.addEventListener('click', () => {
    setSoundEnabled(!isSoundEnabled(store), store);
    sync();
    playSound('success', store);
  });
  sync();
  return el('div', { className: 'toolbar' }, btn);
}

function footer(): HTMLElement {
  const items = legalPages.map((p) => el('li', {}, el('a', { href: `#/${p.slug}` }, p.title)));
  return el('footer', { className: 'site-footer' }, el('nav', { ariaLabel: 'Informations légales' }, el('ul', {}, ...items)));
}

function showLegal(slug: string): void {
  const page = findLegal(slug);
  if (!page) {
    showHome();
    return;
  }
  const sections = page.sections.flatMap((s) => [el('h2', {}, s.heading), el('p', {}, s.text)]);
  const back = el('a', { href: '#/' }, '← Accueil');
  render(
    el('p', {}, back),
    el('article', { className: 'legal' }, el('h1', {}, page.title), ...sections),
    footer(),
  );
}

const socialCtx: SocialContext = {
  games,
  today,
  render,
  setCleanup: (fn) => {
    cleanup = fn;
  },
  showHome,
};

/** Session perdue en cours d'usage : écran de repli, aucun jeu ni progression locale (sans session, le serveur ne sert pas ce front). */
function showGate(): void {
  render(
    el('div', { className: 'hero' }, logo(), el('h2', {}, 'Interlude')),
    el('p', { className: 'tagline lead' }, TAGLINE),
    ...buildGate(import.meta.env.VITE_ORQEA_APP_URL),
    footer(),
  );
}

/** Notice d'information de première connexion : l'acceptation est enregistrée et exigée par le serveur. */
function showConsent(): void {
  const view = buildConsent({
    onAccept: () => {
      const c = getConnection();
      if (!c) return;
      view.setBusy(true);
      view.setStatus('');
      api.acceptConsent(c.consent.version).then(
        (consent) => setConnection({ ...c, consent }),
        () => {
          view.setBusy(false);
          view.setStatus('Enregistrement impossible pour le moment. Réessayez.');
        },
      );
    },
    onRefuse: () => {
      view.setBusy(true);
      void api.logout().finally(() => {
        eraseData(defaultFullStore());
        setConnection(null);
      });
    },
  });
  render(el('div', { className: 'hero' }, logo(), el('h2', {}, 'Interlude')), ...view.nodes, footer());
}

function showPending(): void {
  render(el('p', { role: 'status' }, 'Connexion à Orqea…'));
}

function route(): void {
  const legal = /^#\/([\w-]+)$/.exec(location.hash);
  if (legal && findLegal(legal[1] as string)) return showLegal(legal[1] as string);
  if (authState === 'pending') return showPending();
  if (authState === 'out') return showGate();
  if (authState === 'consent') return showConsent();
  if (location.hash.startsWith(CHALLENGE_PREFIX)) return showChallengeScreen(socialCtx);
  if (location.hash === '#/equipe') return showTeamScreen(socialCtx);
  const m = /^#\/([\w-]+)$/.exec(location.hash);
  if (m && findLegal(m[1] as string)) showLegal(m[1] as string);
  else showHome();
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
  // Dernier état émis par le jeu : à la victoire, il devient la solution envoyée au serveur.
  let lastState: unknown = saved?.state;
  playingGameId = game.id;
  beginPuzzle(game.id);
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
  // Un autre onglet a terminé cette partie : on arrête ici le chrono et on affiche l'issue enregistrée.
  const stopWatching = watchGameFinished(game.id, today, store, (outcome) => {
    timer.stop();
    showResult(game, { failed: !outcome.solved, timeMs: outcome.timeMs });
  });
  const stop = (): void => {
    if (playingGameId === game.id) playingGameId = null;
    stopWatching();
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
    el('h1', {}, gameIcon(game.id), game.name),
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
      onPenalty: (ms) => timer.addPenalty(ms),
      onState: (state) => {
        lastState = state;
        session.setState(state);
        persist();
      },
      onSolved: () => {
        const timeMs = timer.stop();
        timerEl.textContent = formatDuration(timeMs);
        saveSolution(game.id, today, lastState, store);
        persist(true);
        playSound('success', store);
        recordSolvedDay(today, store);
        resultTimer = window.setTimeout(() => showResult(game, { failed: false, timeMs }), 600);
      },
      onFailed: () => {
        const timeMs = timer.stop();
        timerEl.textContent = formatDuration(timeMs);
        persist(false, true);
        playSound('failure', store);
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
    el('h1', {}, gameIcon(game.id), failed ? 'Raté…' : 'Bravo !'),
    el('p', { className: 'result-text' }, text),
    el('p', { className: 'muted next-switch' }, formatNextSwitch()),
    el('div', { className: 'actions' }, copy, home),
    status,
    resultSocialBlock(
      socialCtx,
      game,
      {
        solved: !failed,
        timeMs: outcome ? outcome.timeMs : (progress?.timeMs ?? 0),
        moves: progress?.moves ?? 0,
        solution: failed ? undefined : loadSolution(game.id, today, store),
      },
      text,
    ),
  );
}

watchStorage(() => {
  if (homeShown) showHome();
});
window.addEventListener('hashchange', route);

// --- Intégration Orqea ---------------------------------------------------------------------
// Un compte Orqea est obligatoire : sans session serveur, seule la page « Interlude s'ouvre depuis Orqea » (et les
// pages légales) est affichée.
// Mode « token » (défaut) : Orqea ouvre Interlude avec `#orqea_token=<jeton>`. Le jeton est lu, effacé de l'URL
// aussitôt, puis envoyé une seule fois au serveur Interlude (cookie de session HttpOnly en retour). Il n'est ni
// journalisé ni stocké. Sans jeton, la session est restaurée depuis le cookie ; sans cookie valide, page Orqea.
// Mode « iframe » (VITE_ORQEA_MODE=iframe, inactif par défaut) : le jeton reçu par postMessage est échangé contre la
// même session serveur ; sans elle, page Orqea. La progression des agents vient alors uniquement du pont postMessage.
const orqeaMode = parseMode(import.meta.env.VITE_ORQEA_MODE);
const urlToken = orqeaMode === 'token' ? takeTokenFromUrl() : null;
route();

/** Un autre compte que le précédent sur ce navigateur : on n'hérite pas de sa progression locale. */
function adoptOwner(userId: string): void {
  const full = defaultFullStore();
  if (full.getItem(OWNER_KEY) === userId) return;
  eraseData(full);
  full.setItem(OWNER_KEY, userId);
}

let orqeaUi: OrqeaUi | null = null;
let poller: AgentsPoller | null = null;
onConnectionChange((c: Connection | null) => {
  const previous = authState;
  authState = !c ? 'out' : c.consent.accepted ? 'in' : 'consent';
  if (c) adoptOwner(c.user.id);
  // Overlay et interrogation des agents seulement une fois la notice acceptée (le serveur refuse tout avant).
  const ready = authState === 'in';
  if (ready && !orqeaUi) orqeaUi = mountOrqeaUi(document.body, () => playSound('notify', store));
  else if (!ready && orqeaUi) {
    orqeaUi.destroy();
    orqeaUi = null;
  }
  if (ready && playingGameId) beginPuzzle(playingGameId);
  if (ready && !poller && orqeaMode === 'token') {
    poller = startAgentsPoller({
      fetchAgents: () => api.agents(),
      onTasks: (tasks) => orqeaUi?.setProgress(tasks),
      onDone: (d) => orqeaUi?.toast(d),
      intervalMs: parsePollMs(import.meta.env.VITE_AGENTS_POLL_MS),
    });
  } else if (!ready && poller) {
    poller.stop();
    poller = null;
  }
  // Entrée ou sortie de session : on redessine l'écran courant (jamais en cours de partie sur un simple rafraîchissement).
  if (previous !== authState) route();
});

const asConnection = (me: { user: Connection['user']; team: Connection['team']; consent: Connection['consent'] }): Connection => ({
  kind: 'server',
  user: me.user,
  team: me.team,
  consent: me.consent,
});

if (orqeaMode === 'iframe') {
  onSessionChange((session) => {
    if (session && !hasServerSession()) {
      void api.createSession(session.token).then(
        (me) => setConnection(asConnection(me)),
        () => setConnection(null),
      );
    }
  });
  startBridge({
    allowedOrigins: parseAllowedOrigins(import.meta.env.VITE_ORQEA_ORIGINS),
    parent: getParentWindow(),
    target: window,
    events: {
      onProgress: (msg) => orqeaUi?.setProgress(msg.tasks),
      onTaskDone: (msg) => orqeaUi?.toast(msg),
    },
  });
  void api.me().then(
    (me) => setConnection(asConnection(me)),
    () => {
      // Pas de session par cookie : on attend le jeton d'Orqea quelques secondes, puis page Orqea.
      window.setTimeout(() => {
        if (!getConnection()) setConnection(null);
      }, 3000);
    },
  );
} else {
  void (urlToken === null ? api.me() : api.createSession(urlToken)).then(
    (me) => setConnection(asConnection(me)),
    () => setConnection(null), // pas de session, jeton refusé ou serveur injoignable : page Orqea
  );
}
