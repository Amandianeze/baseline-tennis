export type Side = 0 | 1;

export interface Format {
  bestOf: 1 | 3;
  /** Games needed for a set; a tiebreak is played at this many games all. */
  games: number;
}

export interface Score {
  format: Format;
  pts: [number, number];
  games: [number, number];
  /** Finished sets, as games won by each side. */
  sets: [number, number][];
  setsWon: [number, number];
  tb: boolean;
  /** Who served the first point of the current tiebreak. */
  tbFirst: Side;
  /** Who serves the current game (ignored during a tiebreak). */
  gameServer: Side;
  winner: Side | null;
}

export interface PointResult {
  game: boolean;
  set: boolean;
  match: boolean;
  tiebreak: boolean;
  changeEnds: boolean;
}

export const other = (s: Side): Side => (s ? 0 : 1);

export function newScore(format: Format, firstServer: Side = 0): Score {
  return { format, pts: [0, 0], games: [0, 0], sets: [], setsWon: [0, 0], tb: false, tbFirst: 0, gameServer: firstServer, winner: null };
}

/** Who serves the next point. In a tiebreak the serve changes after the first point, then every two. */
export function serverFor(s: Score): Side {
  if (!s.tb) return s.gameServer;
  const n = s.pts[0] + s.pts[1];
  return ((n + 1) >> 1) % 2 ? other(s.tbFirst) : s.tbFirst;
}

/** True when the next point is served from the deuce (right-hand) court. */
export const deuceCourt = (s: Score): boolean => (s.pts[0] + s.pts[1]) % 2 === 0;

export function awardPoint(s: Score, w: Side): PointResult {
  const r: PointResult = { game: false, set: false, match: false, tiebreak: false, changeEnds: false };
  if (s.winner !== null) return r;
  const l = other(w);
  s.pts[w]++;
  const need = s.tb ? 7 : 4;
  if (!(s.pts[w] >= need && s.pts[w] - s.pts[l] >= 2)) return r;
  r.game = true;
  s.games[w]++;
  s.pts = [0, 0];
  const setWon = s.tb || (s.games[w] >= s.format.games && s.games[w] - s.games[l] >= 2);
  s.gameServer = s.tb ? other(s.tbFirst) : other(s.gameServer);
  if (setWon) {
    r.set = true;
    s.sets.push([s.games[0], s.games[1]]);
    s.setsWon[w]++;
    s.games = [0, 0];
    s.tb = false;
    if (s.setsWon[w] > s.format.bestOf / 2) {
      r.match = true;
      s.winner = w;
    }
  } else if (s.games[0] === s.format.games && s.games[1] === s.format.games) {
    r.tiebreak = true;
    s.tb = true;
    s.tbFirst = s.gameServer;
  } else {
    r.changeEnds = (s.games[0] + s.games[1]) % 2 === 1;
  }
  return r;
}

/** The umpire's call for the current game, with `them` as the opponent's short name. */
export function callText(s: Score, them: string): string {
  const [a, b] = s.pts;
  if (s.tb) return `TB ${a}–${b}`;
  const n = ['0', '15', '30', '40'];
  if (a >= 3 && b >= 3) return a === b ? 'Deuce' : a > b ? 'Adv you' : `Adv ${them}`;
  return `${n[a]}–${n[b]}`;
}

export const setLine = (s: Score, sep: string): string => s.sets.map((x) => `${x[0]}–${x[1]}`).join(sep);

export function formatName(f: Format): string {
  const set = f.games === 6 ? 'set' : `short set`;
  return f.bestOf === 1 ? `One ${set}` : `Best of 3 ${set}s`;
}
