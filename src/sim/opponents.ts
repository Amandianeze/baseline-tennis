import { clamp } from './constants';

/** Everything that makes one opponent play differently from another. */
export interface Profile {
  id: string;
  name: string;
  /** Three letters for the scoreboard. */
  tag: string;
  style: string;
  blurb: string;
  /** Sprite variant: 0 plain, 1 cap, 2 headband, 3 tall hair. */
  look: 0 | 1 | 2 | 3;
  /** Rough strength, 1 to 10, used to simulate the matches you don't play. */
  rating: number;
  /** Running speed in pixels per frame (you run at 1.6). */
  sp: number;
  /** Frames before they react to your shot. */
  react: number;
  /** Chance of an unforced error, on a ball they are set for. */
  err: number;
  /** How much of the pressure on them they feel: below 1 keeps their head when stretched, above 1 cracks. */
  poise: number;
  /** Groundstroke speed: base and random extra. */
  v: [number, number];
  /** 0 hits anywhere, 1 hits away from you, 2 hits hard at the lines. */
  aim: 0 | 1 | 2;
  /** Chance of a drop shot when you are deep. */
  drop: number;
  /** Chance of a lob when you are at the net. */
  lob: number;
  /** Chance of a high, looping ball in a normal rally. */
  moon: number;
  /** Chance of a slice in a normal rally. */
  slice: number;
  /** Chance of following a deep shot in to the net. */
  approach: number;
  /** Chance of following a first serve in to the net. */
  serveVolley: number;
  /** First-serve speed. */
  sv: number;
  /** Chance of a first-serve fault. */
  fault: number;
  /** Chance of serving at a corner of the box instead of the middle. */
  place: number;
  /** Stamina drain multiplier: below 1 is fitter than you. */
  drain: number;
}

export const OPPONENTS: Profile[] = [
  {
    id: 'tansy', name: 'Pip Tansy', tag: 'TAN', style: 'Rookie', look: 0, rating: 1,
    blurb: 'First season on tour. Gets the ball back, most of the time.',
    sp: 1.0, react: 24, err: 0.12, poise: 1.2, v: [2.2, 0.4], aim: 0,
    drop: 0, lob: 0.4, moon: 0.05, slice: 0, approach: 0, serveVolley: 0,
    sv: 2.7, fault: 0.22, place: 0, drain: 1.2,
  },
  {
    id: 'marsh', name: 'Odile Marsh', tag: 'MAR', style: 'Moonballer', look: 3, rating: 2,
    blurb: 'Loops everything high and deep and waits for you to get bored.',
    sp: 1.2, react: 20, err: 0.05, poise: 1, v: [2.2, 0.3], aim: 0,
    drop: 0, lob: 0.8, moon: 0.55, slice: 0.05, approach: 0, serveVolley: 0,
    sv: 2.7, fault: 0.12, place: 0, drain: 0.9,
  },
  {
    id: 'kessel', name: 'Bruno Kessel', tag: 'KES', style: 'Big server', look: 1, rating: 4,
    blurb: 'Huge serve, heavy forehand, heavy legs. Make him run.',
    sp: 1.1, react: 18, err: 0.06, poise: 1.1, v: [2.9, 0.7], aim: 1,
    drop: 0, lob: 0.4, moon: 0, slice: 0, approach: 0.1, serveVolley: 0.15,
    sv: 3.7, fault: 0.22, place: 0.6, drain: 1.5,
  },
  {
    id: 'okafor', name: 'Wren Okafor', tag: 'OKA', style: 'Grinder', look: 2, rating: 5,
    blurb: 'Never misses and never tires. You will have to hit through her.',
    sp: 1.4, react: 13, err: 0.025, poise: 1, v: [2.3, 0.4], aim: 1,
    drop: 0.04, lob: 0.7, moon: 0.15, slice: 0.15, approach: 0, serveVolley: 0,
    sv: 2.9, fault: 0.08, place: 0.2, drain: 0.55,
  },
  {
    id: 'vandermeer', name: 'Ilse Vandermeer', tag: 'VAN', style: 'Serve and volley', look: 1, rating: 6,
    blurb: 'At the net before you have finished your swing. Lob her or pass her.',
    sp: 1.35, react: 12, err: 0.05, poise: 1, v: [2.6, 0.6], aim: 1,
    drop: 0.05, lob: 0.5, moon: 0, slice: 0.2, approach: 0.7, serveVolley: 0.85,
    sv: 3.3, fault: 0.14, place: 0.6, drain: 1.1,
  },
  {
    id: 'roque', name: 'Dante Roque', tag: 'ROQ', style: 'Touch artist', look: 3, rating: 7,
    blurb: 'Drop shots, slices and lobs. Nothing arrives at the same pace twice.',
    sp: 1.55, react: 12, err: 0.035, poise: 0.75, v: [2.5, 0.6], aim: 2,
    drop: 0.4, lob: 0.85, moon: 0.1, slice: 0.4, approach: 0.2, serveVolley: 0,
    sv: 3.0, fault: 0.12, place: 0.5, drain: 1.0,
  },
  {
    id: 'ishii', name: 'Mako Ishii', tag: 'ISH', style: 'Counterpuncher', look: 2, rating: 8,
    blurb: 'Turns your pace against you and runs down everything.',
    sp: 1.65, react: 10, err: 0.025, poise: 0.75, v: [2.7, 0.7], aim: 2,
    drop: 0.1, lob: 0.7, moon: 0, slice: 0.15, approach: 0.2, serveVolley: 0.05,
    sv: 3.2, fault: 0.1, place: 0.6, drain: 0.75,
  },
  {
    id: 'voss', name: 'Sable Voss', tag: 'VOS', style: 'Champion', look: 1, rating: 10,
    blurb: 'World number one. No weak wing, no cheap points.',
    sp: 1.6, react: 9, err: 0.02, poise: 0.75, v: [2.9, 0.6], aim: 2,
    drop: 0.15, lob: 0.75, moon: 0, slice: 0.15, approach: 0.35, serveVolley: 0.25,
    sv: 3.5, fault: 0.1, place: 0.8, drain: 0.9,
  },
];

export const opponent = (id: string): Profile => OPPONENTS.find((o) => o.id === id) ?? OPPONENTS[0];

export const surname = (p: Profile): string => p.name.split(' ').slice(1).join(' ') || p.name;

/**
 * The same opponent, easier or harder. `d` runs from about -1 (much easier) to +1 (much harder);
 * it changes how sharp they are, never their style.
 */
export function tune(p: Profile, d: number): Profile {
  if (!d) return p;
  return {
    ...p,
    sp: p.sp + 0.25 * d,
    react: Math.max(3, Math.round(p.react - 4 * d)),
    err: clamp(p.err * (1 - 0.4 * d), 0, 0.4),
    poise: p.poise * (1 - 0.15 * d),
    v: [p.v[0] + 0.25 * d, p.v[1]],
    sv: p.sv + 0.25 * d,
    fault: clamp(p.fault * (1 - 0.3 * d), 0, 0.5),
  };
}
