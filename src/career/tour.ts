import { OPPONENTS, type Profile, opponent, surname, tune } from '../sim/opponents';
import { Rng } from '../sim/rng';
import type { Format } from '../sim/scoring';
import type { SurfaceId } from '../sim/surfaces';

export interface EventDef {
  id: string;
  name: string;
  surface: SurfaceId;
  /** Shifts every opponent's sharpness for this event (see `tune`). */
  boost: number;
  /** The seven opponents in the draw. */
  draw: string[];
}

const ids = (skip: string): string[] => OPPONENTS.filter((o) => o.id !== skip).map((o) => o.id);

/** The tour, in order. Winning an event unlocks the next. */
export const EVENTS: EventDef[] = [
  { id: 'mossbank', name: 'Mossbank Open', surface: 'grass', boost: -0.6, draw: ids('voss') },
  { id: 'terracotta', name: 'Terracotta Cup', surface: 'clay', boost: -0.3, draw: ids('voss') },
  { id: 'harbour', name: 'Harbour Classic', surface: 'hard', boost: 0, draw: ids('tansy') },
  { id: 'masters', name: 'Baseline Masters', surface: 'hard', boost: 0.25, draw: ids('tansy') },
];

export const ROUND_NAMES = ['Quarter-final', 'Semi-final', 'Final'];
export const ROUND_SHORT = ['QF', 'SF', 'F'];

/** Early rounds are one set; the final is best of three short sets. */
export const roundFormat = (round: number): Format => (round < 2 ? { bestOf: 1, games: 6 } : { bestOf: 3, games: 4 });

export const YOU = 'you';

export interface Tie {
  a: string;
  b: string;
  winner?: string;
  score?: string;
}

/** One attempt at one event. */
export interface Run {
  event: number;
  seed: number;
  /** The round you play next: 0 to 2, or 3 once the event is over for you. */
  round: number;
  /** You have been knocked out. */
  out: boolean;
  /** Ties by round. Yours is always first in its round while you are alive. */
  rounds: Tie[][];
}

/** A new draw: you meet the weakest player first and the top seeds are in the other half. */
export function startRun(event: number, seed: number): Run {
  const r = [...EVENTS[event].draw].sort((x, y) => opponent(x).rating - opponent(y).rating);
  const slots = [YOU, r[0], r[2], r[3], r[1], r[5], r[4], r[6]];
  return { event, seed, round: 0, out: false, rounds: [pair(slots)] };
}

const pair = (names: string[]): Tie[] => {
  const ties: Tie[] = [];
  for (let i = 0; i < names.length; i += 2) ties.push({ a: names[i], b: names[i + 1] });
  return ties;
};

function simulate(t: Tie, rng: Rng, format: Format): void {
  const ra = opponent(t.a).rating, rb = opponent(t.b).rating;
  const aWins = rng.chance(1 / (1 + 10 ** ((rb - ra) / 5)));
  t.winner = aWins ? t.a : t.b;
  const g = format.games;
  const set = (): string => {
    const k = rng.int(10);
    return k < 2 ? `${g + 1}–${g}` : k < 4 ? `${g + 1}–${g - 1}` : `${g}–${rng.int(g - 1)}`;
  };
  t.score = format.bestOf === 3 ? `${set()} ${set()}` : set();
}

/** Record your result for the current round and play out every other tie in it. */
export function advance(run: Run, won: boolean, score: string): void {
  if (run.round > 2 || run.out) return;
  const mine = run.rounds[run.round][0];
  mine.winner = won ? YOU : mine.b;
  mine.score = score;
  if (!won) run.out = true;
  // Once you are out, the rest of the event is played without you.
  for (let r = run.round; r < 3; r++) {
    const rng = new Rng(run.seed + r * 7919);
    for (const t of run.rounds[r]) if (!t.winner) simulate(t, rng, roundFormat(r));
    if (r < 2) run.rounds[r + 1] = pair(run.rounds[r].map((t) => t.winner as string));
    if (won) break;
  }
  run.round = won ? run.round + 1 : 3;
}

export const isChampion = (run: Run): boolean => run.round === 3 && !run.out;
export const isOver = (run: Run): boolean => run.round === 3;

/** Who you play next, tuned for the event, or null if the event is over for you. */
export function nextOpponent(run: Run): Profile | null {
  if (isOver(run)) return null;
  return tune(opponent(run.rounds[run.round][0].b), EVENTS[run.event].boost);
}

export const champion = (run: Run): string | null => run.rounds[2]?.[0].winner ?? null;

export const label = (id: string): string => (id === YOU ? 'YOU' : surname(opponent(id)).toUpperCase());
