import { NB, NET, clamp } from '../src/sim/constants';
import type { Input, Match } from '../src/sim/match';

/** A simple stand-in for a human: tracks the ball, runs in for drop shots, swings on time, aims away from the opponent and serves at the top of the toss. */
export function bot(m: Match): Input {
  const { P, B } = m;
  const inp: Input = { dx: 0, dy: 0, a: false, b: false };
  const go = (tx: number, ty: number): void => {
    if (Math.abs(tx - P.x) > 1.6) inp.dx = tx > P.x ? 1 : -1;
    if (Math.abs(ty - P.y) > 1.4) inp.dy = ty > P.y ? 1 : -1;
  };
  if (m.phase === 'serve') {
    if (m.server === 0) inp.a = B.toss ? B.vz <= 0.06 : m.timer > 20;
  } else if (m.phase === 'rally') {
    if (B.by === 1) {
      const ty = B.ly < NB - 60 ? clamp(B.ly + (B.spin === 'drop' ? 12 : 34), NET + 14, NB + 4) : NB + 4;
      const t = B.vy > 0 ? (P.y - B.y) / B.vy : 99;
      go(B.x + B.vx * clamp(t, 0, 200) - 4, ty);
      if (B.b >= 1 && t > 0 && t <= 2.6 && P.sw === 0) inp.a = true;
      if (inp.a || P.sw > 0) inp.dx = m.Q.x < 80 ? 1 : -1;
    } else go(80, NB + 4);
  }
  return inp;
}

/** Play a match to the end with the bot at the controls. Returns the number of steps taken. */
export function playOut(m: Match, maxSteps = 2_000_000): number {
  let n = 0;
  while (!m.finished && n < maxSteps) {
    m.step(bot(m));
    m.sfx.length = 0;
    n++;
  }
  return n;
}
