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
  isRelaxedPreferred,
  loadMode,
  loadProgress,
  loadSolution,
  recordSolvedDay,
  saveMode,
  saveSolution,
  saveProgress,
  setRelaxedPreferred,
} from './core/storage';
import { type PlayMode, relaxedExplanation, supportsRelaxed } from './core/play-mode';
import { watchGameFinished } from './core/crosstab';
import { watchStorage } from './core/sync';
import { createProgressSession } from './core/session';
import { createTimer, formatDuration } from './core/timer';
import { isSoundEnabled, playSound, setSoundEnabled } from './core/sound';
import { gameIcon, logo } from './ui/icons';
import { setPageTitle } from './ui/title';
import { genreOf, roman } from './ui/programme';
import { applyTheme, effectiveTheme, saveTheme } from './ui/theme';
import { findLegal, legalPages, legalSummary, legalTitle } from './ui/legal';
import { createNotifier } from './orqea/notifications';
import { startAgentsPoller, type AgentsPoller } from './orqea/agents';
import { api } from './orqea/api';
import { buildGate, buildPresentation, tagline } from './orqea/gate';
import { buildConsent } from './orqea/consent';
import { beginPuzzle } from './orqea/puzzle-start';
import { getParentWindow, parseAllowedOrigins, startBridge } from './orqea/bridge';
import { type Connection, getConnection, hasServerSession, onConnectionChange, setConnection } from './orqea/connection';
import { parseMode, parsePollMs } from './orqea/mode';
import { onSessionChange } from './orqea/session';
import { takeTokenFromUrl } from './orqea/token';
import { type OrqeaUi, mountOrqeaUi } from './orqea/ui';
import { getLang, setLang, t } from './i18n';
import { applyLang } from './i18n/dom';
import { resultSocialBlock, showChallengeScreen, showTeamScreen, type SocialContext } from './social/ui';
import { CHALLENGE_PREFIX } from './social/challenge';
import { eraseData } from './social/data';
import { defaultFullStore } from './social/store';

const root = document.getElementById('app');
if (!root) throw new Error('#app introuvable');
const app: HTMLElement = root;

const store = defaultStore();
applyTheme(store);
applyLang(document);
const today = dayKey();
/** Durée (ms) du « rappel » : la grille résolue reste visible, reflet de laiton, avant l'écran de résultat. */
const CURTAIN_MS = 1500;
const prefersReducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  delete app.dataset.game;
  app.replaceChildren(...nodes);
  // Lever de rideau : l'animation (désactivée sous prefers-reduced-motion) repart à chaque changement d'écran.
  app.classList.remove('lever');
  void app.offsetWidth;
  app.classList.add('lever');
  // Écran large (présentation de l'accueil) : classe plutôt que :has(), absent de Firefox avant 121.
  app.classList.toggle('wide', nodes.some((n) => n instanceof Element && (n.matches('.presentation') || n.querySelector('.presentation') !== null)));
  app.focus();
}

/** Le mouvement (jeu) en cours colore l'écran : accent propre au jeu, voir theme.css. */
function setMovement(game: AnyGame): void {
  app.dataset.game = game.id;
}

/** « Mouvement III » : numéro d'ordre du jeu au programme, en chiffres romains. */
function movementKicker(game: AnyGame, suffix = ''): HTMLElement {
  const n = games.findIndex((g) => g.id === game.id) + 1;
  return el('p', { className: 'kicker' }, `${t('game.movement', { n: roman(n), genre: genreOf(game.id) })}${suffix}`);
}

function showHome(): void {
  setPageTitle();
  const streak = getStreak(today, store);
  const list = el('ul', { className: 'game-list' });
  for (const game of games) {
    const progress = loadProgress(game.id, today, store);
    const card = el(
      'button',
      { type: 'button', className: 'btn game-card' },
      gameIcon(game.id),
      el('span', { className: 'game-title' }, el('span', { className: 'game-name' }, game.name), el('span', { className: 'game-genre' }, genreOf(game.id))),
    );
    card.dataset.game = game.id;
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
    relaxedOption(),
    el('div', { className: 'hero' }, logo(), el('div', {}, el('p', { className: 'kicker' }, t('home.kicker')), el('h1', {}, 'Interlude'))),
    el('p', { className: 'tagline lead' }, tagline()),
    el('p', {}, t('home.intro')),
    el('p', { className: 'muted' }, `${today}${streak > 0 ? ` · 🔥 ${streak}` : ''}`),
    el('h2', { className: 'programme-title' }, t('home.programme')),
    list,
    ...(about ? [el('details', { className: 'about' }, el('summary', {}, t('home.about')), about)] : []),
    el('p', { className: 'team-link' }, el('a', { href: '#/equipe', className: 'btn' }, t('home.team'))),
    footer(),
  );
  homeShown = true;
}

/** Bouton à bascule : libellé fixe « Sons », l'état n'est porté que par `aria-pressed` (l'état affiché est masqué aux lecteurs d'écran). */
function soundToggle(): HTMLElement {
  const btn = el('button', { type: 'button', className: 'btn subtle' });
  const label = el('span', {}, t('home.sounds'));
  const state = el('span', { className: 'toggle-state' });
  state.setAttribute('aria-hidden', 'true');
  btn.append(label, ' ', state);
  const sync = (): void => {
    const on = isSoundEnabled(store);
    state.textContent = on ? t('home.soundsOn') : t('home.soundsOff');
    btn.setAttribute('aria-pressed', String(on));
  };
  btn.addEventListener('click', () => {
    setSoundEnabled(!isSoundEnabled(store), store);
    sync();
    playSound('success', store);
  });
  sync();
  return el('div', { className: 'toolbar' }, langToggle(), themeToggle(), btn);
}

/** Bascule FR/EN : mémorise le choix et recharge la page (les textes, l'overlay Orqea et les jeux sont relus dans la nouvelle langue). */
function langToggle(): HTMLElement {
  const btn = el('button', { type: 'button', className: 'btn subtle lang-toggle' }, t('lang.switch'));
  btn.lang = getLang() === 'fr' ? 'en' : 'fr';
  btn.setAttribute('aria-label', t('lang.switchLabel'));
  btn.addEventListener('click', () => {
    setLang(getLang() === 'fr' ? 'en' : 'fr');
    location.reload();
  });
  return btn;
}

/** Bouton à bascule « Thème clair » : sombre par défaut pour tout le monde, le clair est un choix mémorisé. */
function themeToggle(): HTMLElement {
  const btn = el('button', { type: 'button', className: 'btn subtle' }, t('home.themeLight'));
  const sync = (): void => btn.setAttribute('aria-pressed', String(effectiveTheme(store) === 'light'));
  btn.addEventListener('click', () => {
    saveTheme(effectiveTheme(store) === 'light' ? 'dark' : 'light', store);
    applyTheme(store);
    sync();
  });
  sync();
  return btn;
}

/** Mode détendu (WCAG 2.2.1) : préférence pour Cadence et Sprint, appliquée aux parties pas encore commencées. */
function relaxedOption(): HTMLElement {
  const input = el('input', { type: 'checkbox', id: 'relaxed-mode', checked: isRelaxedPreferred(store) });
  input.setAttribute('aria-describedby', 'relaxed-help');
  input.addEventListener('change', () => setRelaxedPreferred(input.checked, store));
  return el(
    'div',
    { className: 'relaxed-option' },
    el('label', { htmlFor: 'relaxed-mode' }, input, ` ${t('home.relaxed')}`),
    el('p', { className: 'muted', id: 'relaxed-help' }, `${relaxedExplanation()} ${t('home.relaxedApplies')}`),
  );
}

function footer(): HTMLElement {
  const items = legalPages.map((p) => el('li', {}, el('a', { href: `#/${p.slug}` }, legalTitle(p, getLang()))));
  return el('footer', { className: 'site-footer' }, el('nav', { ariaLabel: t('footer.legal') }, el('ul', {}, ...items)));
}

function showLegal(slug: string): void {
  const page = findLegal(slug);
  if (!page) {
    showHome();
    return;
  }
  const title = legalTitle(page, getLang());
  setPageTitle(title);
  // Le texte des pages légales reste en français ; en anglais, un résumé le précède (le texte français garde lang="fr").
  const summary = legalSummary(page, getLang());
  const sections = page.sections.flatMap((s) => [el('h2', {}, s.heading), el('p', {}, s.text)]);
  const body = el('div', {}, ...sections);
  if (summary !== null) body.lang = 'fr';
  const back = el('a', { href: '#/' }, t('legal.back'));
  render(
    el('p', {}, back, ' ', langToggle()),
    el(
      'article',
      { className: 'legal' },
      el('p', { className: 'kicker' }, t('legal.kicker')),
      el('h1', {}, title),
      ...(summary === null ? [] : [el('p', { className: 'legal-summary' }, el('strong', {}, `${t('legal.frenchOnly')} `), summary)]),
      body,
    ),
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
  setPageTitle(t('gate.title'));
  render(
    el('p', { className: 'toolbar' }, langToggle()),
    el('div', { className: 'hero' }, logo(), el('h2', {}, 'Interlude')),
    el('p', { className: 'tagline lead' }, tagline()),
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
          view.setStatus(t('consent.error'));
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
  setPageTitle(t('consent.pageTitle'));
  render(el('p', { className: 'toolbar' }, langToggle()), el('div', { className: 'hero' }, logo(), el('h2', {}, 'Interlude')), ...view.nodes, footer());
}

function showPending(): void {
  setPageTitle();
  render(el('p', { role: 'status' }, t('app.connecting')));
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
  // Mode détendu : verrouillé au premier coup d'une partie ; sinon, la préférence du joueur (Cadence et Sprint seulement).
  const wanted: PlayMode = loadMode(game.id, today, store) ?? (!saved && isRelaxedPreferred(store) ? 'relaxed' : 'normal');
  const mode: PlayMode = supportsRelaxed(game.id) ? wanted : 'normal';
  let moves = saved?.moves ?? 0;
  const timer = createTimer(undefined, saved?.timeMs ?? 0);
  timer.start();

  const timerEl = el('span', { className: 'timer', role: 'timer' }, formatDuration(timer.elapsed()));
  // Mode détendu : le chrono n'est pas affiché (aucune pression du temps) ; le temps reste mesuré.
  timerEl.hidden = mode === 'relaxed';
  const back = el('button', { type: 'button', className: 'btn' }, t('game.back'));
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

  setPageTitle(game.name);
  render(
    el('div', { className: 'bar' }, back, timerEl),
    movementKicker(game),
    el('h1', {}, gameIcon(game.id), game.name),
    stage,
  );
  setMovement(game);
  cleanup = stop;

  instance = game.mount(
    stage,
    puzzle,
    {
      onMove: () => {
        moves += 1;
        if (supportsRelaxed(game.id)) saveMode(game.id, today, mode, store);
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
        // Rappel : la grille résolue reste à l'écran le temps du reflet de laiton (plus court si l'on préfère moins de mouvement).
        stage.classList.add('is-solved');
        resultTimer = window.setTimeout(() => showResult(game, { failed: false, timeMs }), prefersReducedMotion() ? 600 : CURTAIN_MS);
      },
      onFailed: () => {
        const timeMs = timer.stop();
        timerEl.textContent = formatDuration(timeMs);
        persist(false, true);
        playSound('failure', store);
        resultTimer = window.setTimeout(() => showResult(game, { failed: true, timeMs }), 2500);
      },
    },
    { ...(saved?.state === undefined ? {} : { resume: saved.state }), mode },
  );
}

/** `outcome` : issue courante connue de l'appelant ; à défaut, relue depuis le stockage. */
function showResult(game: AnyGame, outcome?: { failed: boolean; timeMs: number }): void {
  const progress = loadProgress(game.id, today, store);
  const failed = outcome ? outcome.failed : progress?.failed === true && !progress.solved;
  const mode: PlayMode = supportsRelaxed(game.id) ? (loadMode(game.id, today, store) ?? 'normal') : 'normal';
  setPageTitle(t(failed ? 'result.titleFailed' : 'result.title', { game: game.name }));
  const text = formatResult({
    gameName: game.name,
    day: today,
    timeMs: outcome ? outcome.timeMs : (progress?.timeMs ?? 0),
    streak: getStreak(today, store),
    failed,
    relaxed: mode === 'relaxed',
  });
  const status = el('p', { role: 'status' });
  const copy = el('button', { type: 'button', className: 'btn primary' }, t('result.copy'));
  copy.addEventListener('click', () => {
    void copyText(text).then((method) => {
      status.textContent = method === 'failed' ? t('result.copyFailed') : t('result.copied');
    });
  });
  const home = el('button', { type: 'button', className: 'btn' }, t('result.home'));
  home.addEventListener('click', showHome);
  render(
    movementKicker(game, ` · ${game.name}`),
    el('h1', {}, gameIcon(game.id), failed ? t('result.lost') : t('result.won')),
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
        mode,
      },
      text,
    ),
  );
  setMovement(game);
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

const notifier = createNotifier();
let orqeaUi: OrqeaUi | null = null;
let poller: AgentsPoller | null = null;
onConnectionChange((c: Connection | null) => {
  const previous = authState;
  authState = !c ? 'out' : c.consent.accepted ? 'in' : 'consent';
  if (c) adoptOwner(c.user.id);
  // Overlay et interrogation des agents seulement une fois la notice acceptée (le serveur refuse tout avant).
  const ready = authState === 'in';
  if (ready && !orqeaUi) orqeaUi = mountOrqeaUi(document.body, () => playSound('notify', store), notifier);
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
      keepPollingHidden: () => notifier.state() === 'on',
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
