import type { GameCallbacks, GameDefinition, GameInstance, MountOptions } from '../../core/game';
import './cadence.css';
import { LEAD_IN, accuracy, beatTimes, generate, judge, markerPosition, passed, solve, timingFor } from './logic';
import type { CadencePuzzle } from './logic';

export type { CadencePuzzle } from './logic';

type Outcome = 'solved' | 'failed';

export interface CadenceState {
  outcome: Outcome;
  /** Instants (ms depuis le premier tap) des taps joués : le serveur les rejuge contre le calendrier. */
  taps?: number[];
}

function parseOutcome(raw: unknown): Outcome | null {
  const o = (raw as Partial<CadenceState> | null | undefined)?.outcome;
  return o === 'solved' || o === 'failed' ? o : null;
}

function mount(
  container: HTMLElement,
  puzzle: CadencePuzzle,
  callbacks: GameCallbacks,
  options?: MountOptions,
): GameInstance {
  const relaxed = options?.mode === 'relaxed';
  const { scale, tolerance } = timingFor(relaxed ? 'relaxed' : 'normal');
  const times = beatTimes(puzzle, LEAD_IN, scale);
  const total = times.length;
  const endAt = (times[total - 1] as number) + tolerance + 250;
  const reduced =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const root = document.createElement('div');
  root.className = 'cadence' + (reduced ? ' is-static' : '');

  const intro = document.createElement('p');
  const cue = reduced ? 'l’indicateur passe à ●' : 'le marqueur atteint la zone verte';
  intro.textContent = relaxed
    ? `Mode détendu : tapez (clic, toucher ou Espace) quand ${cue}. Le rythme est ralenti et les fenêtres sont larges ; visez 70 % de réussite. Ce résultat ne sera pas classé.`
    : `Tapez (clic, toucher ou Espace) quand ${cue}. Le rythme s’accélère : visez 70 % de réussite.`;

  const track = document.createElement('div');
  track.className = 'cadence-track';
  track.setAttribute('aria-hidden', 'true');
  const zone = document.createElement('div');
  zone.className = 'cadence-zone';
  const marker = document.createElement('div');
  marker.className = 'cadence-marker';
  track.append(zone, marker);

  const indicator = document.createElement('div');
  indicator.className = 'cadence-static';
  indicator.setAttribute('aria-hidden', 'true');
  indicator.textContent = '○';

  const pad = document.createElement('button');
  pad.type = 'button';
  pad.className = 'cadence-pad';

  const status = document.createElement('p');
  status.className = 'cadence-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  root.append(intro, track, indicator, pad, status);
  container.append(root);

  let running = false;
  let finished = false;
  let startedAt = 0;
  let raf: number | undefined;
  let endTimer: number | undefined;
  let hits = 0;
  let strays = 0;
  let used = new Set<number>();
  let taps: number[] = [];

  const elapsed = (): number => performance.now() - startedAt;

  const frame = (): void => {
    if (!running) return;
    const t = elapsed();
    if (reduced) {
      const near = times.some((b) => Math.abs(t - b) <= tolerance);
      indicator.classList.toggle('is-beat', near);
      indicator.textContent = near ? '●' : '○';
    } else {
      const pos = markerPosition(t, times);
      const x = pos * Math.max(0, track.clientWidth - marker.clientWidth);
      marker.style.transform = `translateX(${x.toFixed(1)}px)`;
    }
    raf = window.requestAnimationFrame(frame);
  };

  const stopLoops = (): void => {
    running = false;
    if (raf !== undefined) window.cancelAnimationFrame(raf);
    if (endTimer !== undefined) window.clearTimeout(endTimer);
    raf = undefined;
    endTimer = undefined;
  };

  const finish = (): void => {
    stopLoops();
    finished = true;
    pad.disabled = true;
    pad.textContent = 'Terminé';
    const pct = Math.round(accuracy(hits, strays, total) * 100);
    const win = passed(hits, strays, total);
    status.textContent = win
      ? `Bravo ! ${hits} balises sur ${total} (${pct} %).`
      : `Raté : ${hits} balises sur ${total} (${pct} %). Il fallait 70 %.`;
    callbacks.onState?.({ outcome: win ? 'solved' : 'failed', taps } satisfies CadenceState);
    if (win) callbacks.onSolved();
    else callbacks.onFailed?.();
  };

  const start = (): void => {
    hits = 0;
    strays = 0;
    used = new Set();
    taps = [];
    running = true;
    startedAt = performance.now();
    pad.textContent = 'Taper !';
    status.textContent = 'Préparez-vous…';
    endTimer = window.setTimeout(finish, endAt);
    frame();
  };

  let lastTapAt = -Infinity;
  const tap = (): void => {
    if (finished) return;
    lastTapAt = performance.now();
    if (!running) {
      start();
      return;
    }
    const t = elapsed();
    taps.push(Math.round(t));
    callbacks.onMove();
    const j = judge(t, times, tolerance, used);
    if (j.hit) {
      used.add(j.index);
      hits++;
      status.textContent = `Réussi : ${hits} sur ${total}.`;
    } else {
      // Avant la 1re balise, un tap prématuré n'est pas puni.
      if (t >= LEAD_IN * scale - tolerance) strays++;
      status.textContent = 'Raté.';
    }
  };

  const onPointerDown = (e: Event): void => {
    e.preventDefault();
    tap();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    const isSpace = e.code === 'Space' || e.key === ' ';
    const isEnterOnPad = e.key === 'Enter' && e.target === pad;
    if (!isSpace && !isEnterOnPad) return;
    const target = e.target as HTMLElement | null;
    if (target && target !== pad && /^(INPUT|TEXTAREA|SELECT|A|BUTTON)$/.test(target.tagName)) return;
    e.preventDefault();
    if (!e.repeat) tap();
  };
  pad.addEventListener('pointerdown', onPointerDown);
  pad.addEventListener('click', (e) => {
    // Clic synthétique (lecteur d'écran, test) : ni pointeur ni clavier déjà traités.
    if (e.detail === 0 && performance.now() - lastTapAt > 400) tap();
  });
  window.addEventListener('keydown', onKeyDown);

  // Reprise : un résultat déjà acquis est restitué ; une partie interrompue repart de zéro.
  const prior = parseOutcome(options?.resume);
  if (prior) {
    finished = true;
    pad.disabled = true;
    pad.textContent = 'Terminé';
    if (prior === 'solved') {
      status.textContent = 'Séquence déjà réussie.';
      callbacks.onSolved();
    } else {
      status.textContent = 'Séquence déjà jouée : objectif non atteint.';
      callbacks.onFailed?.();
    }
  } else {
    pad.textContent = 'Taper pour commencer';
    pad.focus();
  }

  return {
    destroy() {
      stopLoops();
      window.removeEventListener('keydown', onKeyDown);
      container.replaceChildren();
    },
  };
}

export const cadenceGame: GameDefinition<CadencePuzzle, CadenceState> = {
  id: 'cadence',
  name: 'Cadence',
  icon: '🥁',
  generate,
  solve,
  mount,
};
