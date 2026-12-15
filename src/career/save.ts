import type { MatchStats } from '../sim/stats';
import type { SurfaceId } from '../sim/surfaces';
import { EVENTS, type Run } from './tour';

export interface Career {
  played: number;
  won: number;
  aces: number;
  doubleFaults: number;
  winners: number;
  errors: number;
  points: number;
  longestRally: number;
}

export interface MatchRecord {
  opp: string;
  won: boolean;
  score: string;
  /** For example "Mossbank Open QF", or "Exhibition". */
  where: string;
  date: number;
}

export interface Save {
  v: 1;
  sound: boolean;
  /** How many tour events are open. */
  unlocked: number;
  /** Titles won at each event. */
  titles: number[];
  run: Run | null;
  career: Career;
  /** Most recent first. */
  history: MatchRecord[];
  /** Last exhibition settings. */
  ex: { opp: string; surface: SurfaceId; level: number; long: boolean };
}

const KEY = 'baseline-save-v1';
const HISTORY_MAX = 20;

export const newSave = (): Save => ({
  v: 1,
  sound: true,
  unlocked: 1,
  titles: EVENTS.map(() => 0),
  run: null,
  career: { played: 0, won: 0, aces: 0, doubleFaults: 0, winners: 0, errors: 0, points: 0, longestRally: 0 },
  history: [],
  ex: { opp: 'tansy', surface: 'hard', level: 1, long: false },
});

/** Add a finished match to the career totals and the history. */
export function record(save: Save, rec: MatchRecord, stats: MatchStats): void {
  const c = save.career, s = stats.side[0];
  c.played++;
  if (rec.won) c.won++;
  c.aces += s.aces;
  c.doubleFaults += s.doubleFaults;
  c.winners += s.winners;
  c.errors += s.errors;
  c.points += s.points;
  c.longestRally = Math.max(c.longestRally, stats.longestRally);
  save.history.unshift(rec);
  save.history.length = Math.min(save.history.length, HISTORY_MAX);
}

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Read the save, falling back to a fresh one if it is missing, unreadable or from another version. */
export function load(store: Store | null): Save {
  const fresh = newSave();
  if (!store) return fresh;
  try {
    const raw = store.getItem(KEY);
    if (!raw) {
      // Carry over the sound setting from the single-file version of the game.
      if (store.getItem('baseline-sound') === '0') fresh.sound = false;
      return fresh;
    }
    const d = JSON.parse(raw) as Partial<Save>;
    if (d.v !== 1) return fresh;
    const out: Save = { ...fresh, ...d, career: { ...fresh.career, ...d.career }, ex: { ...fresh.ex, ...d.ex } };
    out.titles = EVENTS.map((_, i) => d.titles?.[i] ?? 0);
    out.history = Array.isArray(d.history) ? d.history : [];
    if (out.run && !EVENTS[out.run.event]) out.run = null;
    return out;
  } catch {
    return fresh;
  }
}

export function persist(store: Store | null, save: Save): void {
  try {
    store?.setItem(KEY, JSON.stringify(save));
  } catch {
    // Storage can be full or blocked; the game carries on without saving.
  }
}

export function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
