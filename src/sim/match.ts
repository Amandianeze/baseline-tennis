import { CL, CR, FT, GR, H, MID, NB, NET, NH, SF, SN, clamp } from './constants';
import { cpuMove, cpuServe } from './ai';
import type { Profile } from './opponents';
import { Rng } from './rng';
import { type Format, type Score, type Side, awardPoint, deuceCourt, newScore, other, serverFor } from './scoring';
import { SERVES, SHOTS, type ServeId, type ShotId, type Spin } from './shots';
import { type MatchStats, newStats } from './stats';
import { SURFACES, type Surface, type SurfaceId, bounceFactors } from './surfaces';

/** One frame of controls for the near player. `a` and `b` are true only on the frame the button goes down. */
export interface Input {
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
  a: boolean;
  b: boolean;
}

export const NO_INPUT: Input = { dx: 0, dy: 0, a: false, b: false };

export interface Player {
  x: number;
  y: number;
  /** Frames left in the swing; 0 when not swinging. */
  sw: number;
  /** Run-cycle counter. */
  step: number;
  mv: boolean;
  /** How hard they are running, 0 to 1. Running flat out is what drains stamina. */
  effort: number;
  /** Overhead pose: 1 tossing, 2 serving or smashing. */
  over: 0 | 1 | 2;
  /** After a point: 1 celebrating, -1 dejected. */
  mood: -1 | 0 | 1;
  /** Stamina, 0 to 100. */
  stam: number;
  /** The current swing was started with B. */
  touch: boolean;
  /** Timing error of the current swing: negative is early, positive is late. */
  e: number;
  /** The CPU has decided to play this point from the net. */
  atNet: boolean;
}

export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Bounces since it was last hit. */
  b: number;
  /** Who hit it last; -1 before the serve. */
  by: -1 | Side;
  serve: boolean;
  toss: boolean;
  spin: Spin;
  /** Where the server stood, to check the serve lands in the diagonal box. */
  sx: number;
  fast: boolean;
  /** Where the last shot was aimed to land. */
  ly: number;
}

export interface Fx {
  x: number;
  y: number;
  t: number;
  /** 0 bounce mark, 1 hit spark. */
  k: 0 | 1;
}

export type Phase = 'serve' | 'rally' | 'over';

export type Sfx =
  | 'hit' | 'cpu' | 'smash' | 'bounce' | 'net' | 'toss' | 'fault'
  | 'win' | 'lose' | 'game' | 'lgame' | 'mwin' | 'mlose';

export interface MatchConfig {
  seed: number;
  surface: SurfaceId;
  opponent: Profile;
  format: Format;
}

/** How tired a player is, from 0 (fresh) to 1 (spent). Fatigue only starts to bite below half stamina. */
export const fatigue = (p: Player): number => clamp(1 - p.stam / 50, 0, 1);
const pace = (p: Player): number => 1 - 0.28 * fatigue(p);

const newPlayer = (x: number, y: number, stam: number): Player =>
  ({ x, y, sw: 0, step: 0, mv: false, effort: 0, over: 0, mood: 0, stam, touch: false, e: 0, atNet: false });

/**
 * One match, as a deterministic simulation: no drawing, no sound, no clock, no Math.random.
 * Call `step` 60 times a second with the near player's input, then read the state to draw it
 * and drain `sfx` to play it.
 */
export class Match {
  readonly cfg: MatchConfig;
  readonly rng: Rng;
  readonly surface: Surface;
  /** The opponent's profile. */
  readonly L: Profile;
  readonly score: Score;
  readonly stats: MatchStats;
  P: Player;
  Q: Player;
  B!: Ball;
  phase: Phase = 'serve';
  server: Side = 0;
  serveNo: 1 | 2 = 1;
  timer = 0;
  wait = 85;
  tick = 0;
  msg = '';
  shake = 0;
  fx: Fx[] = [];
  /** Hits in the current point. */
  rally = 0;
  /** The CPU will misjudge the shot now in the air. */
  cpuMiss = false;
  /** Frames until the CPU reacts to the shot now in the air. */
  react = 0;
  /** True once the last point has been played and its celebration has finished. */
  finished = false;
  /** Sounds raised since the last drain, in order. */
  sfx: Sfx[] = [];

  constructor(cfg: MatchConfig) {
    this.cfg = cfg;
    this.rng = new Rng(cfg.seed);
    this.surface = SURFACES[cfg.surface];
    this.L = cfg.opponent;
    this.score = newScore(cfg.format, 0);
    this.stats = newStats();
    this.P = newPlayer(100, NB + 8, 100);
    this.Q = newPlayer(60, FT - 8, 100);
    this.newPoint();
  }

  // ---------- points

  private newPoint(): void {
    this.server = serverFor(this.score);
    const sx = deuceCourt(this.score) ? 100 : 60;
    this.P = newPlayer(sx, NB + 8, this.P.stam);
    this.Q = newPlayer(160 - sx, FT - 8, this.Q.stam);
    const s = this.server ? this.Q : this.P, d = this.server ? -1 : 1;
    this.B = { x: s.x + d * 5, y: s.y - d * 2, z: 9, vx: 0, vy: 0, vz: 0, b: 0, by: -1, serve: true, toss: false, spin: 'flat', sx: 0, fast: false, ly: 0 };
    this.phase = 'serve';
    this.timer = 0;
    this.cpuMiss = false;
    this.rally = 0;
    const second = this.serveNo === 2;
    this.msg = this.server === 0
      ? `${second ? 'Second serve' : 'Your serve'} — A to toss`
      : `${this.L.tag} ${second ? 'second serve' : 'to serve'}`;
  }

  private fault(why: string): void {
    if (this.serveNo === 1) {
      this.serveNo = 2;
      this.msg = `${why} — second serve`;
      this.sfx.push('fault');
      this.phase = 'over';
      this.timer = 0;
      this.wait = 50;
    } else {
      this.stats.side[this.server].doubleFaults++;
      this.endPoint(other(this.server), 'Double fault');
    }
  }

  private endPoint(w: Side, why: string): void {
    this.serveNo = 1;
    const who = w ? this.L.tag : 'you';
    const st = this.stats;
    st.side[w].points++;
    st.longestRally = Math.max(st.longestRally, this.rally);
    this.P.mood = w ? -1 : 1;
    this.Q.mood = w ? 1 : -1;
    const r = awardPoint(this.score, w);
    let m = `${why} — point ${who}`;
    let snd: Sfx = w ? 'lose' : 'win';
    this.wait = 85;
    if (r.game) {
      snd = w ? 'lgame' : 'game';
      this.wait = 140;
      // A sit-down at the change of ends is worth more than a walk back to the baseline.
      const rest = r.set ? 30 : r.changeEnds ? 14 : 5;
      this.P.stam = Math.min(100, this.P.stam + rest);
      this.Q.stam = Math.min(100, this.Q.stam + rest);
      if (r.match) {
        m = `${w ? this.L.name + ' wins' : 'You win'} the match`;
        snd = w ? 'mlose' : 'mwin';
        this.wait = 170;
      } else if (r.set) m = `Set to ${who}`;
      else if (r.tiebreak) m = `Game ${who} — tiebreak`;
      else m = `Game ${who}${r.changeEnds ? ' — change ends' : ''}`;
    }
    this.msg = m;
    this.phase = 'over';
    this.timer = 0;
    this.sfx.push(snd);
  }

  // ---------- ball

  /** Send the ball from where it is to land at (tx, ty), slowing it into a higher arc until it clears the net. */
  shoot(h: Side, tx: number, ty: number, speed: number, spin: Spin): void {
    const B = this.B;
    let T = Math.max(14, Math.hypot(tx - B.x, ty - B.y) / speed);
    for (let i = 0; i < 12; i++) {
      B.vx = (tx - B.x) / T;
      B.vy = (ty - B.y) / T;
      B.vz = (GR * T * (T - 1) / 2 - B.z) / T;
      const tn = (NET - B.y) / B.vy;
      if (!(tn > 0 && tn < T) || B.z + B.vz * tn - GR * tn * (tn - 1) / 2 >= NH + 2) break;
      T *= 1.12;
    }
    B.by = h;
    B.b = 0;
    B.spin = spin;
    B.fast = speed > 3.4;
    B.ly = ty;
    this.rally++;
    this.fx.push({ x: B.x, y: B.y - B.z, t: 5, k: 1 });
    if (h === 0) {
      const Q = this.Q;
      // A tired opponent, or one caught at the net by a hard drive, misreads more shots.
      const stretch = (0.3 + Math.abs(tx - Q.x) / 25) * (1 + fatigue(Q)) * (Q.atNet && B.fast ? 1.5 : 1);
      this.cpuMiss = this.rng.chance(this.L.miss * stretch);
      this.react = this.L.react;
    }
  }

  canHit(p: Player, h: Side): boolean {
    const B = this.B;
    if (B.by === h || B.by < 0) return false;
    if (B.serve && B.b === 0) return false;
    return Math.abs(B.x - (p.x + (h ? -4 : 4))) < 13 && Math.abs(B.y - p.y) < 12 && B.z < (h ? 22 : 34);
  }

  private physics(rules: boolean): void {
    const B = this.B;
    const py = B.y;
    B.x += B.vx;
    B.y += B.vy;
    B.z += B.vz;
    B.vz -= GR;
    const h = B.by as Side;
    if (rules && py !== B.y && (py - NET) * (B.y - NET) <= 0 && B.z < NH) {
      B.y = py;
      B.vy *= -0.15;
      B.vx *= 0.2;
      this.sfx.push('net');
      if (B.serve) this.fault('Net');
      else {
        this.stats.side[h].errors++;
        this.endPoint(other(h), 'Into the net');
      }
      return;
    }
    if (B.z <= 0 && B.vz < 0) {
      const f = bounceFactors(B.spin, this.surface);
      B.z = 0;
      B.vz = -B.vz * f[1];
      B.vx *= f[0];
      B.vy *= f[0];
      if (B.vz < 0.15) B.vz = 0;
      if (!rules) return;
      B.b++;
      this.sfx.push('bounce');
      this.fx.push({ x: B.x, y: B.y, t: 40, k: 0 });
      if (B.b === 1) {
        const inX = B.x >= CL && B.x <= CR && (!B.serve || (B.x - MID) * (B.sx - MID) <= 0);
        const inY = h === 0
          ? B.y >= FT && B.y < NET && (!B.serve || B.y >= SF)
          : B.y > NET && B.y <= NB && (!B.serve || B.y <= SN);
        const own = h === 0 ? B.y > NET : B.y < NET;
        if (inX && inY) {
          if (B.serve && this.serveNo === 1) this.stats.side[h].firstIn++;
        } else if (B.serve) this.fault('Fault');
        else {
          this.stats.side[h].errors++;
          this.endPoint(other(h), own ? 'Short of the net' : 'Out');
        }
      } else {
        if (B.serve) this.stats.side[h].aces++;
        else this.stats.side[h].winners++;
        this.endPoint(h, B.serve ? 'Ace' : h === 0 ? 'Winner' : 'Missed it');
      }
    }
  }

  // ---------- serving: toss, then hit near the top

  private serveStep(inp: Input): void {
    const B = this.B;
    const s = this.server ? this.Q : this.P, d = this.server ? -1 : 1;
    if (!B.toss) {
      B.x = s.x + d * 5;
      B.y = s.y - d * 2;
      B.z = 9;
      B.vz = 0;
      if (this.server === 0 ? inp.a : this.timer > 55) {
        B.toss = true;
        B.vz = 1.55;
        s.over = 1;
        this.sfx.push('toss');
      }
    } else {
      B.z += B.vz;
      B.vz -= GR;
      if (this.server === 0) {
        if (inp.a && B.z > 12) this.serveHit(inp);
        else if (B.z < 8) {
          B.toss = false;
          this.P.over = 0;
        }
      } else if (B.vz <= 0) {
        this.stats.side[1].firstTotal += this.serveNo === 1 ? 1 : 0;
        cpuServe(this);
      }
    }
  }

  private serveHit(inp: Input): void {
    const P = this.P, B = this.B, sec = this.serveNo === 2;
    const id: ServeId = inp.dy < 0 ? 'flat' : inp.dy > 0 ? 'kick' : 'std';
    const S = SERVES[id];
    // The toss peaks near 29.5 high: the further below that you hit it, the worse the serve.
    const e = clamp((29.5 - B.z) / 6, 0, 1.3) * S.em * (sec ? 0.5 : 1) * (1 + 0.4 * fatigue(P));
    const tx = 160 - P.x + inp.dx * 14 + this.rng.sym() * e * 18;
    const ty = SF + S.depth + (sec ? 9 : 0) - e * 13 + this.rng.next() * 4;
    P.sw = 12;
    P.over = 2;
    P.stam = Math.max(0, P.stam - 1);
    if (!sec) this.stats.side[0].firstTotal++;
    this.shoot(0, tx, ty, S.v - (sec ? 0.9 : 0) - e * 0.8, S.spin);
    if (e > 1.05) B.vz *= 0.6;
    B.sx = P.x;
    this.sfx.push('hit');
    this.phase = 'rally';
    this.msg = id === 'std' ? (e < 0.2 && !sec ? 'Big serve' : '') : S.name;
  }

  // ---------- players

  private movePlayer(inp: Input): void {
    const P = this.P, k = pace(P);
    let nx = P.x, ny = P.y;
    if (this.phase === 'serve' && this.server === 0) {
      if (!this.B.toss) {
        const lo = P.x > MID ? 84 : 42;
        nx = clamp(P.x + inp.dx * 1.2, lo, lo + 34);
      }
    } else {
      nx = clamp(P.x + inp.dx * 1.6 * k, 6, 154);
      ny = clamp(P.y + inp.dy * 1.4 * k, NET + 12, H - 4);
    }
    P.mv = nx !== P.x || ny !== P.y;
    P.effort = P.mv ? 1 : 0;
    P.x = nx;
    P.y = ny;
    if (P.mv) P.step++;
  }

  private playerHit(inp: Input): void {
    const P = this.P, B = this.B;
    const volley = B.b === 0;
    const id: ShotId = P.touch ? (inp.dy > 0 ? 'slice' : 'lob')
      : B.z >= 18 ? 'smash'
      : volley ? (inp.dy > 0 ? 'drop' : 'volley')
      : inp.dy < 0 ? 'flat' : inp.dy > 0 ? 'drop' : 'top';
    const S = SHOTS[id];
    const e = P.e * S.k * (1 + 0.5 * fatigue(P)), m = Math.abs(e);
    const bad = m > 0.85 && id !== 'lob';
    const tx = MID + inp.dx * S.angle + e * 18 + this.rng.sym() * 3;
    const ty = S.y + this.rng.sym() * 4 - m * (id === 'drop' ? 8 : 16);
    this.shoot(0, tx, ty, bad ? 2.4 : S.v, S.spin);
    B.serve = false;
    if (bad) B.vz *= 0.55;
    P.stam = Math.max(0, P.stam - S.cost);
    if (id === 'smash') {
      P.over = 2;
      this.shake = 7;
      this.sfx.push('smash');
    } else this.sfx.push('hit');
    this.msg = S.name + (e < -0.85 ? ' — far too early' : e < -0.45 ? ' — early' : e > 0.45 ? ' — late' : '');
  }

  private tire(p: Player, drain: number): void {
    if (this.phase !== 'rally') p.stam = Math.min(100, p.stam + 0.07);
    else if (p.effort > 0.25) p.stam = Math.max(0, p.stam - 0.06 * drain * p.effort);
    else p.stam = Math.min(100, p.stam + 0.03);
  }

  // ---------- one step of the game

  step(inp: Input): void {
    if (this.finished) return;
    this.tick++;
    const P = this.P, Q = this.Q;
    this.movePlayer(inp);
    if (this.phase === 'serve') {
      this.timer++;
      this.serveStep(inp);
    } else if (this.phase === 'rally') {
      this.physics(true);
      // physics can end the point, so the phase has to be read again
      if ((this.phase as Phase) === 'rally') {
        cpuMove(this);
        if ((inp.a || inp.b) && P.sw === 0) {
          const B = this.B;
          P.sw = 12;
          P.touch = inp.b;
          P.e = B.by === 1 && B.vy > 0 ? clamp((2.5 - (P.y - B.y) / B.vy) / 8, -1.5, 1.5) : 0;
        }
        if (P.sw > 3 && this.canHit(P, 0)) this.playerHit(inp);
      }
    } else {
      this.physics(false);
      this.timer++;
      if (this.timer > this.wait) {
        if (this.score.winner !== null) this.finished = true;
        else this.newPoint();
      }
    }
    this.tire(P, 1);
    this.tire(Q, this.L.drain);
    if (P.sw) P.sw--;
    if (Q.sw) Q.sw--;
    if (!P.sw && P.over === 2) P.over = 0;
    if (!Q.sw && Q.over === 2) Q.over = 0;
    this.fx = this.fx.filter((f) => --f.t > 0);
    if (this.shake) this.shake--;
  }

  /** The speed multiplier fatigue leaves a player with. */
  pace(p: Player): number {
    return pace(p);
  }

  /** A compact fingerprint of the state, for checking two runs stayed identical. */
  hash(): string {
    const { P, Q, B, score: s } = this;
    return [this.tick, this.phase, P.x, P.y, P.stam, Q.x, Q.y, Q.stam, B.x, B.y, B.z, s.pts, s.games, s.setsWon, this.rng.state]
      .map((v) => (typeof v === 'number' ? v.toFixed(4) : String(v))).join('|');
  }
}
