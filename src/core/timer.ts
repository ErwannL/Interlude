/** Chronomètre avec horloge injectable (tests). */

export type Clock = () => number;

export interface Timer {
  start(): void;
  pause(): void;
  resume(): void;
  stop(): number;
  /** Temps écoulé en ms (hors pauses). */
  elapsed(): number;
  isRunning(): boolean;
  /** Ajoute une pénalité au temps (ms), en marche ou en pause. */
  addPenalty(ms: number): void;
}

export function createTimer(clock: Clock = () => Date.now(), initialMs = 0): Timer {
  let accumulated = initialMs;
  let startedAt: number | null = null;

  const elapsed = (): number =>
    startedAt === null ? accumulated : accumulated + Math.max(0, clock() - startedAt);

  return {
    start() {
      accumulated = initialMs;
      startedAt = clock();
    },
    pause() {
      if (startedAt === null) return;
      accumulated = elapsed();
      startedAt = null;
    },
    resume() {
      if (startedAt !== null) return;
      startedAt = clock();
    },
    stop() {
      accumulated = elapsed();
      startedAt = null;
      return accumulated;
    },
    addPenalty(ms) {
      if (Number.isFinite(ms) && ms > 0) accumulated += ms;
    },
    elapsed,
    isRunning: () => startedAt !== null,
  };
}

/** 102000 → « 1:42 » ; au-delà d'une heure « 1:02:03 ». */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
