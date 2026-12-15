import { describe, expect, it } from 'vitest';
import { cpuMove } from '../src/sim/ai';
import { FT, GR, MID } from '../src/sim/constants';
import { Match, type MatchConfig, NO_INPUT, WIND_EARLY, WIND_FULL, forced } from '../src/sim/match';
import { opponent, tune } from '../src/sim/opponents';

const cfg = (seed = 7): MatchConfig =>
  ({ seed, surface: 'hard', opponent: opponent('okafor'), format: { bestOf: 1, games: 6 } });

/** Put the ball in a rally, after its bounce, on its way to the near player and `frames` from reaching them. */
function feed(m: Match, frames: number, vy = 2.4): void {
  const { P, B } = m;
  m.phase = 'rally';
  Object.assign(B, { x: P.x + 4, y: P.y - vy * frames, z: 8, vx: 0, vy, vz: GR * frames / 2, b: 1, by: 1, serve: false, toss: false, spin: 'top' });
}

/** Frames until the ball reaches the near player, as the next step will see it. */
const due = (m: Match): number => (m.P.y - m.B.y) / m.B.vy - 1;
const speed = (m: Match): number => Math.hypot(m.B.vx, m.B.vy);
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** Tap A with perfect timing and return the match, now holding the player's shot. */
function tap(m: Match): Match {
  feed(m, 3.5);
  m.step({ ...NO_INPUT, a: true, hold: true });
  expect(m.B.by).toBe(0);
  return m;
}

describe('pressure', () => {
  it('forces no errors out of a comfortable shot and most of them out of a desperate one', () => {
    expect(forced(0)).toBe(0);
    expect(forced(0.3)).toBe(0);
    expect(forced(0.65)).toBeGreaterThan(0.2);
    expect(forced(0.65)).toBeLessThan(forced(0.8));
    expect(forced(1)).toBeCloseTo(0.9);
    expect(forced(2)).toBeCloseTo(0.9);
  });

  it('rises with running, with reach and with the pace of the ball', () => {
    const m = new Match(cfg());
    feed(m, 3);
    const set = m.pressure(m.P, 0, 0);
    expect(set).toBeLessThan(0.15);
    expect(m.pressure(m.P, 0, 1)).toBeCloseTo(set + 0.6);
    m.B.x += 13;
    expect(m.pressure(m.P, 0, 0)).toBeCloseTo(set + 0.45);
    m.B.x -= 13;
    m.B.vy = 3.6;
    expect(m.pressure(m.P, 0, 0)).toBeCloseTo(0.4);
  });

  it('builds while a player runs along the baseline and settles once they stop', () => {
    const m = new Match(cfg());
    feed(m, 200, 0.5);
    for (let i = 0; i < 30; i++) m.step({ ...NO_INPUT, dx: 1 });
    expect(m.P.run).toBe(1);
    for (let i = 0; i < 10; i++) m.step(NO_INPUT);
    expect(m.P.run).toBeCloseTo(0.5);
    for (let i = 0; i < 10; i++) m.step(NO_INPUT);
    expect(m.P.run).toBe(0);
    // stepping up to the ball is footwork, not scrambling
    for (let i = 0; i < 30; i++) m.step({ ...NO_INPUT, dy: -1 });
    expect(m.P.run).toBe(0);
  });

  it('makes a shot hit on the run slower and shorter than the same shot hit when set', () => {
    const hit = (run: number) => SEEDS.map((seed) => {
      const m = new Match(cfg(seed));
      m.P.run = run;
      return tap(m);
    });
    const set = hit(0), pressed = hit(1);
    expect(set[0].msg).toBe('Topspin');
    expect(pressed.filter((m) => m.msg === 'Topspin — on the run').length).toBeGreaterThan(SEEDS.length / 2);
    expect(mean(pressed.map(speed))).toBeLessThan(0.93 * mean(set.map(speed)));
    // the far baseline is at the top of the screen, so a shorter ball lands at a larger y
    expect(mean(pressed.map((m) => m.B.ly))).toBeGreaterThan(mean(set.map((m) => m.B.ly)) + 6);
  });

  it('draws far more errors from an opponent on the run against a fast ball than from one who is set', () => {
    /** Feed the opponent one ball and count how often they lose the point with nobody hitting it back. */
    const errors = (run: number, pace: number): number => SEEDS.concat(SEEDS.map((s) => s + 100)).filter((seed) => {
      const m = new Match(cfg(seed));
      const { Q, B } = m;
      m.phase = 'rally';
      m.react = 0;
      Q.run = run;
      Object.assign(B, { x: Q.x - 4, y: Q.y + 2, z: 6, vx: 0, vy: -pace, vz: 0, b: 1, by: 0, serve: false, toss: false, spin: 'top' });
      cpuMove(m);
      expect(B.by).toBe(1);
      for (let i = 0; i < 600 && m.phase === 'rally'; i++) m.step(NO_INPUT);
      expect(m.phase).toBe('over');
      return m.stats.side[0].points === 1;
    }).length;
    const set = errors(0, 2), pressed = errors(1, 3.4);
    expect(set).toBeLessThan(8);
    expect(pressed).toBeGreaterThan(30);
  });

  it('wrong-foots an opponent who is running the other way', () => {
    const react = (dir: -1 | 0 | 1): number => {
      const m = new Match(cfg());
      m.Q.x = MID;
      m.Q.dir = dir;
      m.shoot(0, MID - 30, FT + 30, 2.9, 'top');
      return m.react;
    };
    expect(react(0)).toBe(opponent('okafor').react);
    expect(react(-1)).toBe(opponent('okafor').react);
    expect(react(1)).toBe(2 * opponent('okafor').react);
  });

  it('tunes poise with the rest of an opponent', () => {
    const p = opponent('roque');
    expect(tune(p, 0.5).poise).toBeLessThan(p.poise);
    expect(tune(p, -0.5).poise).toBeGreaterThan(p.poise);
  });
});

describe('wind-up', () => {
  /** Press A early and hold it until the ball is `release` frames away. */
  function windUp(m: Match, frames: number, release = 3.5): Match {
    feed(m, frames);
    m.step({ ...NO_INPUT, a: true, hold: true });
    while (m.B.by === 1 && due(m) > release - 1) m.step({ ...NO_INPUT, hold: true });
    if (m.B.by === 1) m.step(NO_INPUT);
    return m;
  }

  it('swings at once on a tap', () => {
    const m = new Match(cfg());
    feed(m, WIND_EARLY);
    m.step({ ...NO_INPUT, a: true, hold: true });
    expect(m.P.wind).toBe(0);
    expect(m.P.sw).toBeGreaterThan(0);
  });

  it('winds up on an early press that is held, and roots the player while it does', () => {
    const m = new Match(cfg());
    feed(m, 40);
    m.step({ ...NO_INPUT, a: true, hold: true });
    expect(m.P.wind).toBe(1);
    expect(m.P.sw).toBe(0);
    const x = m.P.x;
    m.step({ ...NO_INPUT, dx: 1, hold: true });
    expect(m.P.wind).toBe(2);
    expect(m.P.x - x).toBeCloseTo(0.4 * 1.6 * m.pace(m.P));
  });

  it('hits a held drive harder than a tapped one, and says so', () => {
    const tapped = tap(new Match(cfg())), wound = windUp(new Match(cfg()), WIND_FULL + 8);
    expect(wound.B.by).toBe(0);
    expect(wound.msg).toBe('Topspin — full power');
    expect(speed(wound)).toBeGreaterThan(1.1 * speed(tapped));
    expect(wound.P.stam).toBeLessThan(tapped.P.stam);
  });

  it('adds power in proportion to how long it was held', () => {
    const half = windUp(new Match(cfg()), WIND_FULL / 2 + 4), full = windUp(new Match(cfg()), WIND_FULL + 8);
    expect(speed(half)).toBeGreaterThan(speed(tap(new Match(cfg()))));
    expect(speed(half)).toBeLessThan(speed(full));
  });

  it('swings anyway if A is never released, but late', () => {
    const m = windUp(new Match(cfg()), 30, -99);
    expect(m.B.by).toBe(0);
    expect(m.P.wind).toBe(0);
    expect(m.msg).toBe('Topspin — late');
  });

  it('drops the wind-up when the point ends', () => {
    const m = new Match(cfg());
    feed(m, 200, 0.5);
    Object.assign(m.B, { z: 2, vz: 0 }); // a ball that dies short: it bounces again long before it arrives
    m.step({ ...NO_INPUT, a: true, hold: true });
    expect(m.P.wind).toBe(1);
    for (let i = 0; i < 400 && m.phase === 'rally'; i++) m.step({ ...NO_INPUT, hold: true });
    expect(m.phase).toBe('over');
    expect(m.P.wind).toBe(0);
  });

  it('does not wind up a slice or a lob', () => {
    const m = new Match(cfg());
    feed(m, 40);
    m.step({ ...NO_INPUT, b: true, hold: true });
    expect(m.P.wind).toBe(0);
    expect(m.P.sw).toBeGreaterThan(0);
  });
});
