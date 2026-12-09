import { FT, GR, MID, NB, NET, clamp } from '../src/sim/constants';
import { type Input, type Match, NO_INPUT } from '../src/sim/match';
import { bounceFactors } from '../src/sim/surfaces';

/** Where to stand for the ball now coming: about half-way between its next two bounces, and no further back than just behind the baseline. */
function read(m: Match): { x: number; y: number } {
  let { x, y, z, vx, vy, vz } = m.B;
  const f = bounceFactors(m.B.spin, m.surface);
  const path: { x: number; y: number }[] = [];
  let bounces = m.B.b;
  for (let i = 0; i < 400; i++) {
    x += vx; y += vy; z += vz; vz -= GR;
    if (z <= 0 && vz < 0) {
      if (bounces++ >= 1) break;
      z = 0; vz = -vz * f[1]; vx *= f[0]; vy *= f[0];
    }
    if (bounces >= 1) path.push({ x, y });
  }
  const at = path[Math.floor(path.length * 0.7)] ?? { x, y };
  const back = path.find((q) => q.y >= NB + 6);
  const spot = back && back.y < at.y ? back : at;
  return { x: spot.x, y: clamp(spot.y, NET + 14, NB + 6) };
}

/** What kind of player a bot stands in for. */
export interface BotSpec {
  /** Swing timing error, in frames either side of perfect. */
  jitter: number;
  /** Frames it takes to start moving once the opponent has hit. */
  react: number;
  /** One shot only, or the shot that suits the ball in front of it. */
  shots: 'top' | 'flat' | 'slice' | 'all';
}

interface Plan {
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
  b: boolean;
}

/**
 * A stand-in for a human at the controls: runs to the ball after a reaction delay, swings with a timing
 * error, aims away from the opponent and serves near the top of the toss. With `shots: 'all'` it slices
 * when stretched, lobs a net-rusher, attacks a short ball and winds up when it has time.
 * Each bot keeps its own state, so make one per match.
 */
export function makeBot(spec: BotSpec, seed = 1): (m: Match) => Input {
  let s = seed >>> 0 || 1;
  const sym = (): number => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 31) - 1;
  let seen = -1, off = 0, wait = 0;
  let plan: Plan = { dx: 0, dy: 0, b: false };
  /** Good enough timing to wind up and to drive flat from the baseline. */
  const sharp = spec.jitter <= 3;

  const choose = (m: Match): Plan => {
    const { P, Q } = m;
    const dx = Q.x < MID ? 1 : -1;
    if (spec.shots === 'top') return { dx, dy: 0, b: false };
    if (spec.shots === 'flat') return { dx, dy: -1, b: false };
    if (spec.shots === 'slice') return { dx, dy: 1, b: true };
    const press = m.pressure(P, 0, P.run);
    if (Q.y > NET - 44) return { dx, dy: 0, b: true }; // lob the net-rusher
    if (press > 0.7) return { dx: 0, dy: 1, b: true }; // slice out of trouble, down the middle
    if (press > 0.45) return { dx: 0, dy: 0, b: false }; // not set: keep it in play
    // Set: attack. Off a short ball that is a flat drive, or a drop shot if they are stuck deep; a player with the timing for it drives flat from the baseline too.
    if (press < 0.3 && P.y < NB - 14) return { dx, dy: Q.y < FT - 2 && P.y < NET + 56 ? 1 : -1, b: false };
    if (press < 0.3 && sharp) return { dx, dy: -1, b: false };
    return { dx, dy: 0, b: false };
  };

  return (m: Match): Input => {
    const { P, B } = m;
    const inp: Input = { ...NO_INPUT };
    const go = (tx: number, ty: number): boolean => {
      if (Math.abs(tx - P.x) > 1.6) inp.dx = tx > P.x ? 1 : -1;
      if (Math.abs(ty - P.y) > 1.4) inp.dy = ty > P.y ? 1 : -1;
      return inp.dx === 0 && inp.dy === 0;
    };
    if (m.phase === 'serve') {
      seen = -1;
      if (m.server !== 0) return inp;
      if (!B.toss) {
        inp.a = m.timer > 20;
        if (inp.a) off = Math.round(sym() * spec.jitter);
      } else inp.a = B.vz <= 0.06 * (1 - off);
    } else if (m.phase === 'rally') {
      if (B.by !== 1) {
        go(MID, NB + 4);
        return inp;
      }
      if (m.rally !== seen) {
        seen = m.rally;
        off = Math.round(sym() * spec.jitter);
        wait = spec.react;
      }
      const t = B.vy > 0 ? (P.y - B.y) / B.vy : 99;
      let there = false;
      if (wait > 0) {
        wait--;
        go(MID, NB + 4);
      } else {
        const spot = read(m);
        // Once level with the ball's path, track the ball itself.
        there = go((Math.abs(spot.y - P.y) < 3 ? B.x + B.vx * clamp(t, 0, 200) : spot.x) - 4, spot.y);
      }
      const due = B.b >= 1 && t <= 2.6 + off;
      if (P.wind) inp.hold = !due;
      else if (P.sw === 0) {
        if (due) {
          plan = choose(m);
          inp.a = !plan.b;
          inp.b = plan.b;
        } else if (spec.shots === 'all' && sharp && there && t > 12 && t < 40 && m.Q.y < NET - 44) {
          // In position with time to spare: wind up.
          inp.a = true;
          inp.hold = true;
        }
      }
      if (P.wind && !inp.hold) plan = choose(m);
      if (inp.a || inp.b || P.sw > 0 || (P.wind > 0 && !inp.hold)) {
        inp.dx = plan.dx;
        inp.dy = plan.dy;
      }
    }
    return inp;
  };
}

/** A steady player with perfect timing and no reaction delay who only hits topspin. Stateless, so one will do for any number of matches. */
export function bot(m: Match): Input {
  const { P, B } = m;
  const inp: Input = { ...NO_INPUT };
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

/** Play a match to the end with the steady bot, or the one given, at the controls. Returns the number of steps taken. */
export function playOut(m: Match, play: (m: Match) => Input = bot, maxSteps = 2_000_000): number {
  let n = 0;
  while (!m.finished && n < maxSteps) {
    m.step(play(m));
    m.sfx.length = 0;
    n++;
  }
  return n;
}
