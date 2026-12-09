import type { GameCallbacks, GameDefinition, GameInstance, MountOptions } from '../../core/game';
import { t } from '../../i18n';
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
  const cue = reduced ? t('cadence.cueStatic') : t('cadence.cueMoving');
  intro.textContent = relaxed ? t('cadence.introRelaxed', { cue }) : t('cadence.introNormal', { cue });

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
    pad.textContent = t('cadence.done');
    const pct = Math.round(accuracy(hits, strays, total) * 100);
    const win = passed(hits, strays, total);
    status.textContent = win
      ? t('cadence.win', { hits, total, pct })
      : t('cadence.lose', { hits, total, pct });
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
    pad.textContent = t('cadence.tap');
    status.textContent = t('cadence.ready');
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
    const at = elapsed();
    taps.push(Math.round(at));
    callbacks.onMove();
    const j = judge(at, times, tolerance, used);
    if (j.hit) {
      used.add(j.index);
      hits++;
      status.textContent = t('cadence.hit', { hits, total });
    } else {
      // Avant la 1re balise, un tap prématuré n'est pas puni.
      if (at >= LEAD_IN * scale - tolerance) strays++;
      status.textContent = t('cadence.miss');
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
    pad.textContent = t('cadence.done');
    if (prior === 'solved') {
      status.textContent = t('cadence.alreadyWon');
      callbacks.onSolved();
    } else {
      status.textContent = t('cadence.alreadyLost');
      callbacks.onFailed?.();
    }
  } else {
    pad.textContent = t('cadence.start');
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
