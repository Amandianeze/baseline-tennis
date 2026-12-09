import { CL, CR, FT, GR, MID, NB, NET, SN, clamp } from './constants';
import { type Match, fatigue, forced, settle } from './match';
import type { Spin } from './shots';

/** How far in front of the net a net-rusher stands. */
const NET_POST = NET - 22;

/** The opponent's serve. Better servers aim for the corners of the box and follow it in. */
export function cpuServe(m: Match): void {
  const { Q, B, L, rng } = m;
  const sec = m.serveNo === 2;
  const centre = 160 - Q.x;
  let tx = rng.chance(L.place) ? centre + (rng.chance(0.5) ? 14 : -14) + rng.sym() * 3 : centre + rng.sym() * 10;
  let ty = SN - (sec ? 18 : 10) - rng.next() * 5;
  if (rng.chance(sec ? 0.04 : L.fault * (1 + 0.5 * fatigue(Q)))) {
    if (rng.chance(0.5)) ty = SN + 5 + rng.next() * 8;
    else tx = Q.x < MID ? CR + 4 + rng.next() * 6 : CL - 4 - rng.next() * 6;
  }
  Q.sw = 12;
  Q.over = 2;
  Q.stam = Math.max(0, Q.stam - L.drain);
  Q.atNet = !sec && rng.chance(L.serveVolley);
  m.shoot(1, tx, ty, sec ? 2.5 : L.sv, sec && L.place > 0.4 ? 'top' : 'flat');
  B.sx = Q.x;
  m.sfx.push('cpu');
  m.phase = 'rally';
  m.msg = '';
}

/** The opponent's shot: pick a kind and a target from their profile, where you are standing and how much pressure they are under. */
function cpuHit(m: Match): void {
  const { P, Q, B, L, rng } = m;
  const tired = fatigue(Q);
  const low = B.spin === 'slice'; // a skidding slice is hard to attack
  const press = m.pressure(Q, 1, Q.run) * L.poise;
  /** How free they are to hit the shot they want: 1 when set, 0 at full stretch. */
  const free = 1 - Math.min(1, press);
  const volley = B.b === 0;
  const smash = volley && B.z > 14;
  const lob = !smash && P.y < NET + 34 && rng.chance(L.lob);
  const moon = !lob && !volley && rng.chance(L.moon);
  const drop = !lob && !moon && !smash && P.y > NB - 6 && free > 0.6 && rng.chance(L.drop * (volley ? 1.5 : 1));
  // Those who can slice do it far more when stretched: it is the safe way out of trouble.
  const slice = !lob && !moon && !drop && !volley && rng.chance(L.slice * (press > 0.5 ? 4 : 1));
  // A short ball, or a slow one they are set for, is there to be attacked.
  const short = !volley && L.aim > 0 && free > 0.8 && (Q.y > FT + 16 || Math.sqrt(B.vx * B.vx + B.vy * B.vy) < 2.3);
  /** How much of the pressure the chosen shot feels. */
  const risk = slice ? 0.75 : lob || moon ? 0.6 : drop ? 1.1 : smash ? 0.5 : volley ? 0.6 : 1;
  const away = P.x < MID ? 1 : -1;
  let tx = L.aim === 0
    ? MID + rng.sym() * 25
    : MID + away * (L.aim === 2 || short || volley ? 28 : 16) + rng.sym() * (L.aim === 2 || volley ? 8 : 18);
  let ty = lob || moon ? NB - 8 : drop ? NET + 20 : volley ? NB - 30 - rng.next() * 30 : NB - 12 - rng.next() * 36;
  // Under pressure the reply comes back down the middle and short; a drop shot floats long instead.
  tx = MID + (tx - MID) * (0.4 + 0.6 * free);
  ty += (drop ? 14 : -20) * (1 - free);
  let netted = false;
  // Errors come two ways: unforced, at the rate in their profile, and forced, by the pressure they are under.
  if (rng.chance(Math.min(0.9, L.err * (1 + tired) * (volley ? 1.2 : 1) + forced(press * risk)))) {
    const how = rng.int(3);
    if (how === 0) tx = MID + away * (48 + rng.next() * 8);
    else if (how === 1) ty = NB + 6 + rng.next() * 10;
    else netted = true;
  } else tx = clamp(tx, CL + 6, CR - 6);
  const speed = lob ? 1.7 : moon ? 2 : drop ? 1.9 : slice ? 2.4
    : smash ? 4.6
    : (L.v[0] + rng.next() * L.v[1] - (low ? 0.3 : 0) + (volley ? 0.2 : 0) + (short ? 0.3 : 0) - 0.3 * tired) * (0.8 + 0.2 * free);
  const spin: Spin = drop ? 'drop' : slice ? 'slice' : moon ? 'top' : 'flat';
  Q.sw = 12;
  if (smash) Q.over = 2;
  Q.stam = Math.max(0, Q.stam - (smash ? 2 : 0.8) * L.drain);
  m.shoot(1, tx, ty, speed, spin);
  if (netted) B.vz *= 0.5;
  B.serve = false;
  m.sfx.push(smash ? 'smash' : 'cpu');
  // Follow a deep, firm shot in to the net, and more readily one hit off a short ball.
  if (!Q.atNet && !lob && !moon && !drop && ty > NB - 34 && rng.chance(short ? Math.max(0.5, L.approach) : L.approach)) Q.atNet = true;
}

/** Where the opponent runs this frame, and whether they hit. */
export function cpuMove(m: Match): void {
  const { Q, B, L } = m;
  const home = Q.atNet ? NET_POST : FT - 8;
  let tx = MID, ty = home;
  if (B.by === 1 && Q.atNet) tx = MID + (B.x - MID) * 0.35; // at the net, shade towards the ball
  if (B.by === 0) {
    if (m.react > 0) {
      m.react--;
      tx = Q.x;
      ty = Q.y;
    } else {
      let cut = false;
      if (Q.atNet && B.b === 0 && B.vy < 0) {
        // Can the ball be volleyed as it passes? If it will be overhead, give up the net and chase the lob.
        const yp = clamp(Q.y, NET - 32, NET - 14), t = (yp - B.y) / B.vy;
        if (t > 0) {
          const z = B.z + B.vz * t - GR * t * (t - 1) / 2;
          if (z >= 28) Q.atNet = false;
          else if (z > 0) {
            tx = B.x + B.vx * t + 4;
            ty = yp;
            cut = true;
          }
        }
      }
      if (!cut) {
        ty = Q.atNet ? NET_POST : FT - 8;
        if (B.ly > FT + 40) ty = clamp(B.ly - 16, FT - 8, NET - 14);
        if (B.b >= 1 && B.y > Q.y + 12) ty = clamp(B.y - 8, FT - 14, NET - 14);
        const t = B.vy < 0 ? (ty - B.y) / B.vy : 0;
        tx = B.x + B.vx * Math.max(0, t) + 4;
      }
    }
  }
  const sp = L.sp * m.pace(Q);
  const mx = clamp(tx - Q.x, -sp, sp), my = clamp(ty - Q.y, -sp, sp);
  Q.x = clamp(Q.x + mx, 6, 154);
  Q.y += my;
  Q.mv = Math.abs(mx) > 0.3 || Math.abs(my) > 0.3;
  Q.effort = Math.min(1, Math.hypot(mx, my) / sp);
  Q.dir = mx > 0.3 ? 1 : mx < -0.3 ? -1 : 0;
  settle(Q, Math.abs(mx) / sp);
  if (Q.mv) Q.step++;
  // Groundstrokes after the bounce; volleys only from the forecourt.
  if (B.by === 0 && m.canHit(Q, 1) && (B.b >= 1 || Q.y > NET - 48)) cpuHit(m);
}
