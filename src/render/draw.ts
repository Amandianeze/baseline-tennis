import { CL, CR, DL, DR, FT, H, MID, NB, NET, NH, SF, SN, W } from '../sim/constants';
import { type Match, type Player, WIND_FULL } from '../sim/match';

type Pal = Match['surface']['pal'];

/** Draw one frame of a match onto the 160 x 208 screen. Reads the match and never changes it. */
export function draw(g: CanvasRenderingContext2D, m: Match): void {
  const pal = m.surface.pal, { P, Q, B, tick } = m;
  const R = (x: number, y: number, w: number, h: number, c: string): void => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };

  g.setTransform(1, 0, 0, 1, 0, 0);
  R(0, 0, W, H, pal.md);
  if (m.shake) g.setTransform(1, 0, 0, 1, tick & 1 ? 1 : -1, tick & 2 ? 1 : -1);
  R(DL, FT, DR - DL, NB - FT, pal.lt);
  const ln = pal.hi;
  R(DL, FT, DR - DL + 1, 1, ln); R(DL, NB, DR - DL + 1, 1, ln); R(DL, FT, 1, NB - FT, ln); R(DR, FT, 1, NB - FT, ln);
  R(CL, FT, 1, NB - FT, ln); R(CR, FT, 1, NB - FT, ln); R(CL, SF, CR - CL, 1, ln); R(CL, SN, CR - CL, 1, ln);
  R(MID, SF, 1, SN - SF, ln); R(MID, FT, 1, 3, ln); R(MID, NB - 2, 1, 3, ln);
  for (const f of m.fx) if (f.k === 0) R(Math.round(f.x) - 1, Math.round(f.y), 3, 1, f.t > 18 ? pal.dk : pal.md);
  R(Math.round(B.x) - 1, Math.round(B.y), 3, 1, pal.md); // the ball's shadow

  const done = m.phase === 'over';
  const man = (p: Player, far: boolean): void => {
    const s = far ? -1 : 1, d = pal.dk, c = far ? pal.md : pal.hi, f = p.mv ? (p.step >> 2) & 3 : 0;
    const hop = done && p.mood > 0 ? Math.round(Math.abs(Math.sin(tick / 5)) * 3) : 0, sad = done && p.mood < 0;
    const x = Math.round(p.x), y = Math.round(p.y) - hop, by = y - (f & 1);
    R(x - 4, Math.round(p.y), 8, 2, pal.md);
    const LG = [[-3, 4, 1, 4], [-4, 4, 1, 3], [-2, 4, 0, 4], [-3, 3, 2, 4]][f];
    R(x + LG[0], y - 4, 2, LG[1], d); R(x + LG[2], y - 4, 2, LG[3], d);
    R(x - 3, by - 10, 6, 6, d); R(x - 2, by - 9, 4, 4, c);
    const hy = by - 14 + (sad ? 1 : 0);
    R(x - 2, hy, 4, 4, d);
    if (far) {
      R(x - 1, hy + 1, 2, 2, pal.lt);
      const look = m.L.look;
      if (look === 1) R(x - 2, hy - 1, 5, 1, pal.hi); // cap
      else if (look === 2) R(x - 2, hy, 4, 1, pal.hi); // headband
      else if (look === 3) R(x - 2, hy - 2, 4, 2, d); // tall hair
    } else R(x - 2, hy - 1, 4, 1, pal.hi);
    if (p.over === 1 || hop) R(x - s * 4, by - 14, 1, 6, d);
    else R(x - s * 4, by - 9 + (f === 1 ? 1 : 0), 1, 3, d);
    let rx: number, ry: number;
    if (p.over === 1) { rx = x + s * 6; ry = by - 6; }
    else if (p.over === 2) { if (p.sw > 6) { rx = x + s * 2; ry = by - 22; } else { rx = x + s * 7; ry = by - 11; } }
    else if (p.sw > 9) { rx = x + s * 8; ry = by - 7; }
    else if (p.sw > 6) { rx = x + s * 9; ry = by - 12; }
    else if (p.sw > 3) { rx = x + s * 4; ry = by - 18; }
    else if (p.sw > 0) { rx = x - s * 2; ry = by - 17; }
    else if (p.wind) { rx = x - s * 5; ry = by - 9; } // racket taken back
    else if (hop) { rx = x + s * 5; ry = by - 20; }
    else if (sad) { rx = x + s * 5; ry = by - 5; }
    else { rx = x + s * 5; ry = by - 13 + (f === 3 ? 1 : 0); }
    const ax = x + s * 3, ay = by - 8, y0 = Math.min(ay, ry + 4), y1 = Math.max(ay, ry + 4);
    R(Math.min(ax, rx), ay, Math.abs(rx - ax) + 1, 1, d); R(rx, y0, 1, y1 - y0 + 1, d);
    R(rx - 1, ry, 3, 4, d); R(rx, ry + 1, 1, 2, pal.hi);
    if (p.wind) {
      // A bar over the head fills as the wind-up builds, and flashes once it is full.
      const n = Math.min(8, Math.ceil(p.wind / WIND_FULL * 8));
      R(x - 5, hy - 6, 10, 3, d);
      R(x - 4, hy - 5, n, 1, n === 8 && tick & 4 ? pal.lt : pal.hi);
    }
  };
  const ball = (): void => {
    const x = Math.round(B.x), y = Math.round(B.y - B.z);
    if (B.fast && m.phase === 'rally') for (const k of [2, 4]) R(Math.round(B.x - B.vx * k), Math.round(B.y - B.vy * k - B.z + B.vz * k), 1, 1, pal.hi);
    R(x - 1, y - 2, 3, 4, pal.dk); R(x - 2, y - 1, 5, 2, pal.dk); R(x - 1, y - 1, 3, 2, pal.hi);
  };

  // Painter's order: whatever is further up the court is drawn first, with the net between the two halves.
  const items = [{ y: Q.y, f: () => man(Q, true) }, { y: P.y, f: () => man(P, false) }, { y: B.y, f: ball }];
  items.sort((a, b) => a.y - b.y);
  items.filter((o) => o.y < NET).forEach((o) => o.f());
  net(g, pal);
  items.filter((o) => o.y >= NET).forEach((o) => o.f());
  for (const f of m.fx) if (f.k === 1) { const x = Math.round(f.x), y = Math.round(f.y); R(x - 3, y, 7, 1, pal.hi); R(x, y - 3, 1, 7, pal.hi); }
}

function net(g: CanvasRenderingContext2D, pal: Pal): void {
  g.fillStyle = pal.dk;
  g.fillRect(DL - 5, NET - NH - 2, 1, NH + 3);
  g.fillRect(DR + 4, NET - NH - 2, 1, NH + 3);
  g.fillRect(DL - 4, NET - NH, DR - DL + 8, NH);
  g.fillStyle = pal.md;
  for (let i = DL - 3; i < DR + 4; i += 2) for (let j = NET - NH + 1 + (i & 2 ? 1 : 0); j < NET; j += 2) g.fillRect(i, j, 1, 1);
  g.fillStyle = pal.hi;
  g.fillRect(DL - 4, NET - NH - 1, DR - DL + 8, 1);
}
