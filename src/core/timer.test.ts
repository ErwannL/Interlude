import { describe, expect, it } from 'vitest';
import { createProgressSession } from './session';
import { createTimer, formatDuration } from './timer';

function fakeClock(): { now: () => number; advance: (ms: number) => void } {
  let t = 1000;
  return { now: () => t, advance: (ms) => void (t += ms) };
}

describe('createTimer pénalité', () => {
  it('ajoute la pénalité en marche, en pause et dans stop()', () => {
    const c = fakeClock();
    const timer = createTimer(c.now);
    timer.start();
    c.advance(1000);
    timer.addPenalty(5000);
    expect(timer.elapsed()).toBe(6000);
    timer.pause();
    timer.addPenalty(5000);
    c.advance(9999);
    expect(timer.elapsed()).toBe(11000);
    timer.resume();
    c.advance(500);
    expect(timer.stop()).toBe(11500);
  });
  it('ignore les pénalités négatives ou invalides', () => {
    const timer = createTimer(fakeClock().now);
    timer.start();
    timer.addPenalty(-5);
    timer.addPenalty(Number.NaN);
    expect(timer.elapsed()).toBe(0);
  });
  it('la pénalité fait partie du temps sauvegardé via la session', () => {
    const c = fakeClock();
    const timer = createTimer(c.now);
    const session = createProgressSession();
    timer.start();
    c.advance(2000);
    timer.addPenalty(5000);
    expect(session.snapshot(timer.stop(), 3, true)).toEqual({ solved: true, timeMs: 7000, moves: 3 });
  });
});

describe('createTimer', () => {
  it('mesure le temps écoulé', () => {
    const c = fakeClock();
    const timer = createTimer(c.now);
    timer.start();
    c.advance(1500);
    expect(timer.elapsed()).toBe(1500);
  });
  it('ignore les pauses', () => {
    const c = fakeClock();
    const timer = createTimer(c.now);
    timer.start();
    c.advance(1000);
    timer.pause();
    c.advance(5000);
    expect(timer.elapsed()).toBe(1000);
    timer.resume();
    c.advance(500);
    expect(timer.elapsed()).toBe(1500);
  });
  it('stop fige et renvoie la durée', () => {
    const c = fakeClock();
    const timer = createTimer(c.now);
    timer.start();
    c.advance(2000);
    expect(timer.stop()).toBe(2000);
    c.advance(9999);
    expect(timer.elapsed()).toBe(2000);
    expect(timer.isRunning()).toBe(false);
  });
  it('reprend depuis un temps initial', () => {
    const c = fakeClock();
    const timer = createTimer(c.now, 3000);
    timer.start();
    c.advance(1000);
    expect(timer.elapsed()).toBe(4000);
  });
  it('pause/resume redondants sont sans effet', () => {
    const c = fakeClock();
    const timer = createTimer(c.now);
    timer.resume();
    timer.pause();
    expect(timer.elapsed()).toBe(0);
    timer.start();
    timer.resume();
    c.advance(100);
    expect(timer.elapsed()).toBe(100);
  });
});

describe('formatDuration', () => {
  it('formate m:ss et h:mm:ss', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(102_000)).toBe('1:42');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
    expect(formatDuration(-5)).toBe('0:00');
  });
});
