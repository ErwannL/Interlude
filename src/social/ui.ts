/** Écrans sociaux : équipe, bloc de résultat, défis. La logique métier reste dans les autres fichiers. */

import type { AnyGame } from '../core/game';
import { DAY_CHANGED_MESSAGE, isNoStartError, isStaleDay } from '../core/day-change';
import { copyText } from '../core/result';
import { createRng, dailySeed } from '../core/seed';
import { loadMode, loadProgress } from '../core/storage';
import type { PlayMode } from '../core/play-mode';
import { setPageTitle } from '../ui/title';
import { createTimer, formatDuration } from '../core/timer';
import { api } from '../orqea/api';
import { getConnection, setConnection } from '../orqea/connection';
import type { Badges, Challenge, ChallengeInput, ChallengeResponse, Entry, Player, Season, TeamBackend } from './backend';
import { challengeLink, codeFromHash, decodeChallenge } from './challenge';
import { downloadJson, eraseData } from './data';
import { HttpTeamBackend } from './http';
import { judge, type Verdict } from './ranking';
import { BADGE_INFO, BADGE_ORDER, memberBadgesText, newBadges, newBadgesAnnouncement, scoringText, seasonHeading } from './season';
import { defaultFullStore } from './store';
import { MAX_NAME } from './validate';

export interface SocialContext {
  games: readonly AnyGame[];
  today: string;
  render(...nodes: Node[]): void;
  /** Enregistre un nettoyage exécuté au prochain changement d'écran. */
  setCleanup(fn: () => void): void;
  showHome(): void;
}

/** Services partagés : toujours l'adaptateur HTTP (compte Orqea obligatoire, jamais de mode local). */
const http = new HttpTeamBackend(api);
function services(): { backend: TeamBackend; me: () => Player } {
  return {
    backend: http,
    me: () => {
      const c = getConnection();
      // Les écrans ne sont atteignables qu'avec une session : sinon on retombe sur la page Orqea (voir main.ts).
      if (!c) throw new Error('session Orqea requise');
      return { id: c.user.id, displayName: c.user.displayName };
    },
  };
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const button = (label: string, primary = false): HTMLButtonElement =>
  el('button', { type: 'button', className: primary ? 'btn primary' : 'btn' }, label);

function fieldRow(label: string, input: HTMLInputElement): HTMLElement {
  const id = `f-${Math.random().toString(36).slice(2, 8)}`;
  input.id = id;
  return el('p', { className: 'field' }, el('label', { htmlFor: id }, `${label} `), input);
}

function formatScore(e: { solved: boolean; timeMs: number; moves: number }): string {
  return e.solved ? `${formatDuration(e.timeMs)} · ${e.moves} coups` : '✕';
}

function leaderboardList(entries: readonly Entry[], me: Player): HTMLElement {
  if (entries.length === 0) return el('p', { className: 'muted' }, 'Aucun résultat pour le moment.');
  const list = el('ol', { className: 'board' });
  for (const e of entries) {
    const mine = e.player.id === me.id;
    list.append(
      el(
        'li',
        { className: mine ? 'me' : '' },
        el('strong', {}, e.player.displayName),
        ` — ${formatScore(e)}`,
        mine ? ' (vous)' : '',
      ),
    );
  }
  return list;
}

// --- Bloc affiché sous l'écran de résultat ------------------------------------

export interface ResultSummary {
  solved: boolean;
  timeMs: number;
  moves: number;
  /** État final du jeu, joint au résultat envoyé au serveur (classement vérifié). */
  solution?: unknown;
  /** Mode de la partie (défaut `normal`) : un résultat détendu n'est pas classé. */
  mode?: PlayMode;
}

export function resultSocialBlock(
  ctx: SocialContext,
  game: AnyGame,
  result: ResultSummary,
  shareText: string,
): HTMLElement {
  const { backend, me: getMe } = services();
  const me = getMe();
  const box = el('section', { className: 'social-block' }, el('h2', {}, 'Classement d’équipe du jour'));
  const board = el('div', { className: 'board-wrap' }, el('p', { className: 'muted' }, 'Chargement…'));
  const streakEl = el('p', { className: 'muted' });
  // Région live présente dès le départ : l'annonce d'un badge obtenu y est insérée sans déplacer le focus.
  const badgeEl = el('p', { className: 'badge-news' });
  badgeEl.setAttribute('aria-live', 'polite');
  // aria-live plutôt que role=status : l'écran de résultat a déjà son propre rôle status.
  const status = el('p', {});
  status.setAttribute('aria-live', 'polite');
  const relaxed = result.mode === 'relaxed';
  if (relaxed) {
    box.append(
      el('p', { className: 'muted relaxed-note' }, 'Mode détendu : ce résultat n’apparaît pas dans le classement, mais il compte pour votre série de jours.'),
    );
  }
  box.append(board, streakEl, badgeEl);

  /** Puzzle du jour changé (minuit UTC passé onglet ouvert) : message clair et rechargement sur le nouveau jour. */
  const showDayChanged = (): void => {
    const reload = button('Charger le nouveau puzzle', true);
    reload.addEventListener('click', () => location.reload());
    board.replaceChildren(el('p', { role: 'alert' }, DAY_CHANGED_MESSAGE), reload);
  };

  void (async () => {
    // Le jour UTC a changé depuis le chargement : le résultat ne peut plus être soumis pour le puzzle du jour.
    if (isStaleDay(ctx.today)) return showDayChanged();
    try {
      // Badges avant et après l'envoi : un échec ici ne doit jamais gêner le classement.
      const before = await backend.getBadges().catch(() => null);
      await backend.submitResult({ gameId: game.id, date: ctx.today, ...result, player: me });
      const [entries, streaks] = await Promise.all([backend.getLeaderboard(game.id, ctx.today), backend.getStreaks()]);
      board.replaceChildren(leaderboardList(entries, me));
      streakEl.textContent = `Série : ${streaks.current} jour(s) · meilleure : ${streaks.best}`;
      const after = before ? await backend.getBadges().catch(() => null) : null;
      if (before && after) badgeEl.textContent = newBadgesAnnouncement(newBadges(before.me.badges, after.me.badges));
    } catch (e) {
      if (isNoStartError(e) || isStaleDay(ctx.today)) showDayChanged();
      else board.replaceChildren(el('p', { className: 'muted' }, 'Classement indisponible.'));
    }
  })();

  const share = button('Partager dans l’espace d’équipe');
  share.addEventListener('click', () => {
    backend.shareResult(shareText).then(
      () => {
        status.textContent = 'Résultat publié dans l’espace d’équipe.';
        share.disabled = true;
      },
      () => {
        status.textContent = 'Publication impossible.';
      },
    );
  });
  const actions = el('div', { className: 'actions' }, share);

  // Un résultat détendu n'est pas classé : il ne peut pas servir de score à battre.
  if (result.solved && !relaxed) {
    const challengeBtn = button('Défier un membre');
    const panel = el('div', { className: 'challenge-panel' });
    panel.hidden = true;
    challengeBtn.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) challengePanel(panel, ctx, game, result, me);
    });
    actions.append(challengeBtn);
    box.append(actions, panel, status);
  } else {
    box.append(actions, status);
  }
  return box;
}

function challengePanel(panel: HTMLElement, ctx: SocialContext, game: AnyGame, result: ResultSummary, me: Player): void {
  const { backend } = services();
  const to = el('input', { type: 'text', maxLength: MAX_NAME });
  const create = button('Créer le défi', true);
  const out = el('div', {});
  create.addEventListener('click', () => {
    const input: ChallengeInput = {
      gameId: game.id,
      date: ctx.today,
      from: me,
      target: { timeMs: Math.round(result.timeMs), moves: result.moves },
    };
    if (to.value.trim()) input.toName = to.value;
    backend.sendChallenge(input).then(
      (c) => {
        const link = challengeLink(c, `${location.origin}${location.pathname}`);
        const field = el('input', { type: 'text', readOnly: true, value: link, className: 'link-field' });
        field.setAttribute('aria-label', 'Lien du défi');
        const copy = button('Copier le lien');
        const copied = el('span', {});
        copied.setAttribute('aria-live', 'polite');
        copy.addEventListener('click', () => {
          void copyText(link).then((m) => {
            copied.textContent = m === 'failed' ? 'Copie impossible, sélectionnez le lien.' : 'Lien copié !';
          });
        });
        out.replaceChildren(
          el('p', {}, 'Envoyez ce lien : le destinataire jouera la même grille et verra s’il bat votre score.'),
          field,
          el('div', { className: 'actions' }, copy, copied),
        );
      },
      () => {
        out.replaceChildren(el('p', { role: 'alert' }, 'Création du défi impossible.'));
      },
    );
  });
  panel.replaceChildren(fieldRow('Destinataire (facultatif)', to), create, out);
}

// --- Écran Équipe ---------------------------------------------------------------

export function showTeamScreen(ctx: SocialContext): void {
  setPageTitle('Équipe');
  const { backend, me: getMe } = services();
  const me = getMe();
  const home = el('a', { href: '#/' }, '← Accueil');

  // Le nom vient d'Orqea : il n'est pas modifiable ici.
  const name = el('input', { type: 'text', maxLength: MAX_NAME, value: me.displayName, readOnly: true });

  const streakEl = el('p', {}, 'Série : …');
  const seasonBox = el('div', {}, el('p', { className: 'muted' }, 'Chargement…'));
  const badgesBox = el('div', {}, el('p', { className: 'muted' }, 'Chargement…'));
  const boards = el('div', {});
  const feed = el('ul', { className: 'feed' });
  const challenges = el('ul', { className: 'challenges' });
  const more = button('Voir plus');
  more.hidden = true;
  const challengesBox = el('div', {}, challenges, more);

  void backend.getSeason().then(
    (season) => seasonBox.replaceChildren(...seasonSection(season, me)),
    () => seasonBox.replaceChildren(el('p', { className: 'muted' }, 'Saison indisponible pour le moment.')),
  );
  void backend.getBadges('team').then(
    (badges) => badgesBox.replaceChildren(...badgesSection(badges)),
    () => badgesBox.replaceChildren(el('p', { className: 'muted' }, 'Badges indisponibles pour le moment.')),
  );

  void (async () => {
    try {
      const streaks = await backend.getStreaks();
      streakEl.textContent = `Série en cours : ${streaks.current} jour(s) · meilleure série : ${streaks.best}`;
      for (const game of ctx.games) {
        const entries = await backend.getLeaderboard(game.id, ctx.today);
        boards.append(el('h3', {}, game.name), leaderboardList(entries, getMe()));
      }
      const items = await backend.listFeed();
      if (items.length === 0) feed.append(el('li', { className: 'muted' }, 'Rien pour le moment.'));
      for (const it of items) feed.append(el('li', {}, el('strong', {}, it.player.displayName), ` : ${it.text}`));
      let cursor: string | null = null;
      const loadPage = async (): Promise<void> => {
        const page = await backend.listChallenges(cursor === null ? {} : { cursor });
        if (cursor === null && page.items.length === 0) challenges.append(el('li', { className: 'muted' }, 'Aucun défi.'));
        for (const c of page.items) challenges.append(el('li', {}, challengeLabel(ctx, c)));
        cursor = page.nextCursor;
        more.hidden = cursor === null;
      };
      more.addEventListener('click', () => {
        more.disabled = true;
        loadPage().then(
          () => {
            more.disabled = false;
          },
          () => {
            more.disabled = false;
            challenges.append(el('li', { className: 'muted' }, 'Chargement impossible, réessayez.'));
          },
        );
      });
      await loadPage();
    } catch {
      // Session perdue : la page Orqea prend déjà le relais ; autre erreur : message ci-dessous.
      boards.append(el('p', { className: 'muted' }, 'Chargement impossible pour le moment.'));
    }
  })();

  render(ctx, home, name, streakEl, seasonBox, badgesBox, boards, feed, challengesBox, accountSection(ctx));
}

function seasonSection(s: Season, me: Player): Node[] {
  const nodes: Node[] = [el('p', {}, el('strong', {}, seasonHeading(s.season))), el('p', { className: 'muted' }, scoringText(s.scoring))];
  if (s.standings.length === 0) return [...nodes, el('p', { className: 'muted' }, 'Aucun point pour le moment : la saison commence avec le prochain résultat classé.')];
  const list = el('ol', { className: 'board season-board' });
  list.setAttribute('aria-label', 'Classement de la saison');
  for (const e of s.standings) {
    const mine = e.player.id === me.id;
    const li = el(
      'li',
      { className: mine ? 'me' : '' },
      el('strong', {}, e.player.displayName),
      ` — ${e.points} pts · ${e.wins} victoire(s) · ${e.solved} jeu(x) résolu(s)`,
      mine ? ' (vous)' : '',
    );
    // Rang partagé en cas d'égalité parfaite : la valeur explicite évite une numérotation trompeuse.
    li.value = e.rank;
    list.append(li);
  }
  return [...nodes, list];
}

function badgesSection({ me, team }: Badges): Node[] {
  const mine = el('ul', { className: 'badges' });
  mine.setAttribute('aria-label', 'Mes badges');
  for (const id of BADGE_ORDER) {
    const earned = me.badges.find((b) => b.id === id);
    mine.append(
      el(
        'li',
        { className: earned ? 'badge earned' : 'badge locked' },
        el('strong', {}, BADGE_INFO[id].label),
        earned ? ` : obtenu le ${earned.earnedOn}` : ' : pas encore obtenu',
        el('span', { className: 'muted' }, ` (${BADGE_INFO[id].hint})`),
      ),
    );
  }
  const nodes: Node[] = [mine];
  const mates = team.filter((m) => m.badges.length > 0);
  if (mates.length > 0) {
    const list = el('ul', { className: 'badges mates' });
    list.setAttribute('aria-label', 'Badges de l’équipe');
    for (const m of mates) list.append(el('li', {}, el('strong', {}, m.player.displayName), ` : ${memberBadgesText(m)}`));
    nodes.push(el('h3', {}, 'Dans l’équipe'), list);
  }
  return nodes;
}

function challengeLabel(ctx: SocialContext, c: Challenge): string {
  const game = ctx.games.find((g) => g.id === c.gameId)?.name ?? c.gameId;
  const state = c.status === 'pending' ? 'en attente' : c.status === 'won' ? 'gagné' : c.status === 'lost' ? 'perdu' : 'égalité';
  return `${game} · ${c.date} · de ${c.from.displayName} · à battre : ${formatDuration(c.target.timeMs)} · ${state}`;
}

function render(
  ctx: SocialContext,
  home: HTMLElement,
  name: HTMLInputElement,
  streakEl: HTMLElement,
  season: HTMLElement,
  badges: HTMLElement,
  boards: HTMLElement,
  feed: HTMLElement,
  challenges: HTMLElement,
  account: HTMLElement,
): void {
  ctx.render(
    el('p', {}, home),
    el('p', { className: 'kicker' }, 'Entre nous'),
    el('h1', {}, 'Équipe'),
    el(
      'div',
      { className: 'team' },
      el('h2', {}, 'Mon nom'),
      el('p', { className: 'muted' }, 'Nom fourni par votre compte Orqea.'),
      fieldRow('Nom', name),
      el('h2', {}, 'Séries de jours'),
      streakEl,
      el('h2', {}, 'Saison'),
      season,
      el('h2', {}, 'Badges'),
      badges,
      el('h2', {}, 'Classement du jour'),
      boards,
      el('h2', {}, 'Espace d’équipe'),
      feed,
      el('h2', {}, 'Défis'),
      challenges,
      account,
    ),
  );
}

/** RGPD et session côté serveur : export, suppression du compte, déconnexion. Les données locales sont effacées à la sortie. */
function accountSection(ctx: SocialContext): HTMLElement {
  const status = el('p', { role: 'status' });
  const exportBtn = button('Exporter mes données du serveur (JSON)');
  exportBtn.addEventListener('click', () => {
    api.exportData().then(
      (data) => {
        downloadJson(data, `interlude-serveur-${ctx.today}.json`);
        status.textContent = 'Export du serveur téléchargé.';
      },
      () => {
        status.textContent = 'Export impossible pour le moment.';
      },
    );
  });
  const del = button('Supprimer mon compte Interlude');
  const confirm = button('Confirmer la suppression', true);
  const cancel = button('Annuler');
  const confirmBox = el('div', { className: 'actions' }, confirm, cancel);
  confirmBox.hidden = true;
  del.addEventListener('click', () => {
    confirmBox.hidden = false;
    status.textContent = 'Cela supprime vos résultats, messages, défis et sessions sur le serveur Interlude.';
  });
  cancel.addEventListener('click', () => {
    confirmBox.hidden = true;
    status.textContent = '';
  });
  confirm.addEventListener('click', () => {
    api.deleteAccount().then(
      () => {
        eraseData(defaultFullStore());
        setConnection(null);
      },
      () => {
        confirmBox.hidden = true;
        status.textContent = 'Suppression impossible pour le moment.';
      },
    );
  });
  const signOut = button('Se déconnecter');
  signOut.addEventListener('click', () => {
    void api.logout().finally(() => {
      eraseData(defaultFullStore());
      setConnection(null);
    });
  });
  return el(
    'section',
    { className: 'data-section' },
    el('h2', {}, 'Mon compte Interlude (Orqea)'),
    el(
      'p',
      { className: 'muted' },
      'Vos résultats, messages et défis d’équipe sont conservés sur le serveur Interlude. Vous pouvez les exporter ou les supprimer.',
    ),
    el('div', { className: 'actions' }, exportBtn, del, signOut),
    confirmBox,
    status,
  );
}

// --- Écran de défi reçu ------------------------------------------------------------

function verdictText(v: Verdict, solved: boolean): string {
  if (v === 'won') return 'Gagné ! Vous battez le score à battre.';
  if (v === 'draw') return 'Égalité parfaite.';
  return solved ? 'Perdu… votre score est moins bon.' : 'Perdu… puzzle non résolu.';
}

export function showChallengeScreen(ctx: SocialContext, hash: string = location.hash): void {
  const home = el('p', {}, el('a', { href: '#/' }, '← Accueil'));
  const code = codeFromHash(hash);
  const input = code === null ? null : decodeChallenge(code);
  const game = input ? ctx.games.find((g) => g.id === input.gameId) : undefined;
  if (!input || !game) {
    setPageTitle('Défi');
    ctx.render(home, el('h1', {}, 'Défi'), el('p', { role: 'alert' }, 'Ce lien de défi est invalide ou le jeu est inconnu.'));
    return;
  }
  setPageTitle(`Défi ${game.name}`);
  const { backend } = services();
  const target = input.target;

  const intro = el(
    'p',
    {},
    `${input.from.displayName} vous défie à ${game.name} (puzzle du ${input.date}) : à battre en ${formatDuration(target.timeMs)}, ${target.moves} coups.`,
  );
  const body = el('div', {});
  ctx.render(home, el('h1', {}, 'Défi'), intro, body);

  const finish = async (id: string, response: ChallengeResponse): Promise<void> => {
    let verdict: Verdict = response.solved ? judge(response, target) : 'lost';
    try {
      const saved = await backend.respondChallenge(id, response);
      verdict = saved.status === 'pending' ? verdict : (saved.status as Verdict);
    } catch {
      /* le verdict local reste valable */
    }
    const text = response.solved
      ? `${verdictText(verdict, true)} Votre score : ${formatDuration(response.timeMs)}, ${response.moves} coups.`
      : verdictText(verdict, false);
    body.replaceChildren(el('p', { role: 'status', className: `verdict ${verdict}` }, text));
  };

  void (async () => {
    let challenge: Challenge;
    try {
      challenge = await backend.receiveChallenge(input);
    } catch {
      body.replaceChildren(el('p', { role: 'alert' }, 'Ce défi ne peut pas être enregistré.'));
      return;
    }
    if (challenge.response) {
      await finish(challenge.id, challenge.response);
      return;
    }
    // Même jour déjà joué : on compare directement avec la partie terminée.
    // Une partie jouée en mode détendu n'est pas comparable (elle n'est pas classée) : on rejoue en mode normal.
    const store = defaultFullStore();
    const done = input.date === ctx.today && loadMode(game.id, ctx.today, store) !== 'relaxed' ? loadProgress(game.id, ctx.today, store) : null;
    if (done && (done.solved || done.failed)) {
      await finish(challenge.id, { solved: done.solved, timeMs: Math.round(done.timeMs), moves: done.moves });
      return;
    }
    const play = button('Relever le défi', true);
    play.addEventListener('click', () => playChallenge(ctx, game, input, challenge.id, body, finish));
    body.replaceChildren(play);
  })();
}

function playChallenge(
  ctx: SocialContext,
  game: AnyGame,
  input: ChallengeInput,
  id: string,
  body: HTMLElement,
  finish: (id: string, r: ChallengeResponse) => Promise<void>,
): void {
  const puzzle: unknown = game.generate(createRng(dailySeed(game.id, input.date)));
  const { backend } = services();
  // Le serveur mesure le temps du défi à partir de ce départ (échec ignoré : la réponse sera alors refusée).
  void backend.startChallenge(id);
  const timer = createTimer();
  timer.start();
  let moves = 0;
  let lastState: unknown;
  const timerEl = el('span', { className: 'timer', role: 'timer' }, formatDuration(0));
  const stage = el('div', { className: 'stage' });
  body.dataset.game = game.id;
  body.replaceChildren(el('div', { className: 'bar' }, timerEl), el('h2', {}, game.name), stage);
  const tick = window.setInterval(() => {
    timerEl.textContent = formatDuration(timer.elapsed());
  }, 500);
  let timeout: number | undefined;
  const instance = game.mount(stage, puzzle, {
    onMove: () => {
      moves += 1;
    },
    onState: (state) => {
      lastState = state;
    },
    onSolved: () => {
      const timeMs = Math.round(timer.stop());
      const solution = lastState;
      timeout = window.setTimeout(() => void finish(id, { solved: true, timeMs, moves, solution }), 600);
    },
    onFailed: () => {
      const timeMs = Math.round(timer.stop());
      timeout = window.setTimeout(() => void finish(id, { solved: false, timeMs, moves }), 2500);
    },
  });
  ctx.setCleanup(() => {
    window.clearInterval(tick);
    window.clearTimeout(timeout);
    instance.destroy();
  });
}
