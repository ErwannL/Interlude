/** Sons doux synthétisés (WebAudio, aucun fichier). Désactivés par défaut, préférence persistée. */

import { audioContextCtor } from './compat';
import { type KeyValueStore, defaultStore } from './storage';

export const SOUND_KEY = 'interlude:v1:sound';

export type SoundKind = 'success' | 'failure' | 'notify';

export function isSoundEnabled(store: KeyValueStore = defaultStore()): boolean {
  try {
    return store.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setSoundEnabled(enabled: boolean, store: KeyValueStore = defaultStore()): void {
  try {
    store.setItem(SOUND_KEY, enabled ? 'on' : 'off');
  } catch {
    /* stockage indisponible : préférence non persistée */
  }
}

/** Notes (Hz) de chaque son. */
const NOTES: Record<SoundKind, readonly number[]> = {
  success: [523.25, 659.25, 783.99],
  failure: [392, 329.63],
  notify: [659.25, 880],
};

let ctx: AudioContext | null = null;

/** Joue un son si activé. Ne lève jamais d'erreur (AudioContext absent, autoplay refusé…). */
export function playSound(kind: SoundKind, store: KeyValueStore = defaultStore()): void {
  if (!isSoundEnabled(store)) return;
  try {
    const Ctor = audioContextCtor<typeof AudioContext>();
    if (!Ctor) return;
    ctx ??= new Ctor();
    const audio = ctx;
    void audio.resume?.();
    const start = audio.currentTime;
    NOTES[kind].forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const t = start + i * 0.14;
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  } catch {
    /* son best-effort */
  }
}
