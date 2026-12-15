import { describe, expect, it } from 'vitest';
import { FT, GR, NB, NET, NH, RUN } from '../src/sim/constants';
import { Match, type MatchConfig, NO_INPUT, fatigue } from '../src/sim/match';
import { OPPONENTS, opponent, tune } from '../src/sim/opponents';
import { SURFACES, bounceFactors } from '../src/sim/surfaces';
import { bot, playOut } from './bot';

const cfg = (over: Partial<MatchConfig> = {}): MatchConfig =>
  ({ seed: 7, surface: 'hard', opponent: opponent('okafor'), format: { bestOf: 1, games: 6 }, ...over });

describe('determinism', () => {
  it('replays identically from the same seed and inputs', () => {
    const a = new Match(cfg()), b = new Match(cfg());
    for (let i = 0; i < 20000 && !a.finished; i++) {
      a.step(bot(a));
      b.step(bot(b));
      if (i % 500 === 0) expect(b.hash()).toBe(a.hash());
    }
    expect(b.hash()).toBe(a.hash());
    expect(b.stats).toEqual(a.stats);
  });

  it('diverges with a different seed', () => {
    const a = new Match(cfg({ seed: 1 })), b = new Match(cfg({ seed: 2 }));
    for (let i = 0; i < 6000; i++) { a.step(bot(a)); b.step(bot(b)); }
    expect(b.hash()).not.toBe(a.hash());
  });
});

describe('a full match', () => {
  it.each(OPPONENTS.map((o) => o.id))('against %s finishes with a legal score', (id) => {
    const m = new Match(cfg({ opponent: opponent(id), seed: 11 }));
    playOut(m);
    expect(m.finished).toBe(true);
    const [a, b] = m.score.sets[0];
    expect(Math.max(a, b)).toBeGreaterThanOrEqual(6);
    expect(Math.max(a, b)).toBeLessThanOrEqual(7);
    expect(m.score.winner).toBe(a > b ? 0 : 1);
    const st = m.stats.side;
    for (const s of st) expect(s.firstIn).toBeLessThanOrEqual(s.firstTotal);
    expect(st[0].points + st[1].points).toBeGreaterThanOrEqual(24);
  });

  it('gives the points to the opponent if you never touch the controls', () => {
    const m = new Match(cfg({ opponent: opponent('voss') }));
    for (let i = 0; i < 200000 && !m.finished; i++) m.step(NO_INPUT);
    // You never serve, so only the opponent's service games can be played: the match stalls on your serve.
    expect(m.score.pts[0]).toBe(0);
    expect(m.score.games[0]).toBe(0);
  });
});

describe('shots', () => {
  it('lands the ball where it was aimed, over the net', () => {
    const m = new Match(cfg());
    m.B.x = 90; m.B.y = NB; m.B.z = 6;
    m.shoot(0, 60, FT + 30, 2.9, 'top');
    let over = 0;
    for (let i = 0; i < 400 && m.B.z >= 0; i++) {
      const y0 = m.B.y;
      m.B.x += m.B.vx; m.B.y += m.B.vy; m.B.z += m.B.vz; m.B.vz -= GR;
      if (y0 > NET && m.B.y <= NET) over = m.B.z;
    }
    expect(over).toBeGreaterThan(NH);
    // the ball moves about 3 pixels a frame, so it lands within a frame of the target
    expect(Math.abs(m.B.x - 60)).toBeLessThan(3);
    expect(Math.abs(m.B.y - (FT + 30))).toBeLessThan(3);
  });

  it('bounces lower and faster on grass than on clay', () => {
    const [gh, gv] = bounceFactors('flat', SURFACES.grass), [ch, cv] = bounceFactors('flat', SURFACES.clay);
    expect(gh).toBeGreaterThan(ch);
    expect(gv).toBeLessThan(cv);
  });

  it('keeps a slice lower than topspin on every surface', () => {
    for (const s of Object.values(SURFACES)) expect(bounceFactors('slice', s)[1]).toBeLessThan(bounceFactors('top', s)[1]);
  });
});

describe('stamina', () => {
  it('drains while running in a rally and recovers between points', () => {
    const m = new Match(cfg());
    m.phase = 'rally';
    m.B.by = 1; m.B.z = 30; m.B.vz = 2; // a ball hanging in the air keeps the rally alive
    for (let i = 0; i < 60; i++) m.step({ ...NO_INPUT, dx: i < 30 ? 1 : -1 });
    expect(m.phase).toBe('rally');
    const tired = m.P.stam;
    expect(tired).toBeLessThan(100);
    m.phase = 'serve';
    for (let i = 0; i < 50; i++) m.step(NO_INPUT);
    expect(m.P.stam).toBeGreaterThan(tired);
  });

  it('slows a tired player down', () => {
    const m = new Match(cfg());
    expect(fatigue(m.P)).toBe(0);
    expect(m.pace(m.P)).toBe(RUN);
    m.P.stam = 0;
    expect(fatigue(m.P)).toBe(1);
    expect(m.pace(m.P)).toBeLessThan(0.8 * RUN);
  });
});

describe('opponents', () => {
  it('have unique ids and scoreboard tags', () => {
    expect(new Set(OPPONENTS.map((o) => o.id)).size).toBe(OPPONENTS.length);
    expect(new Set(OPPONENTS.map((o) => o.tag)).size).toBe(OPPONENTS.length);
  });

  it('get sharper when tuned up and duller when tuned down, keeping their style', () => {
    const p = opponent('roque'), hard = tune(p, 0.5), easy = tune(p, -0.5);
    expect(hard.err).toBeLessThan(p.err);
    expect(easy.err).toBeGreaterThan(p.err);
    expect(hard.sp).toBeGreaterThan(easy.sp);
    expect(hard.drop).toBe(p.drop);
    expect(tune(p, 0)).toBe(p);
  });

  it('a net-rusher comes to the net and a baseliner does not', () => {
    const visits = (id: string): number => {
      const m = new Match(cfg({ opponent: opponent(id), seed: 5 }));
      let n = 0;
      for (let i = 0; i < 40000 && !m.finished; i++) { m.step(bot(m)); if (m.phase === 'rally' && m.Q.y > NET - 40) n++; }
      return n;
    };
    expect(visits('vandermeer')).toBeGreaterThan(200);
    expect(visits('okafor')).toBeLessThan(visits('vandermeer') / 4);
  });
});
