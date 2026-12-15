import { FT, NET } from './constants';

export type Spin = 'flat' | 'top' | 'drop' | 'slice';
export type ShotId = 'top' | 'flat' | 'drop' | 'lob' | 'smash' | 'slice' | 'volley';

export interface Shot {
  /** Ball speed in pixels per frame. */
  v: number;
  /** Landing depth on the far side (smaller is deeper). */
  y: number;
  /** Timing strictness: multiplies the timing error. */
  k: number;
  spin: Spin;
  name: string;
  /** Stamina spent. */
  cost: number;
  /** How far towards a sideline holding left or right aims. */
  angle: number;
  /** How much of the pressure on the hitter the shot feels: below 1 is a safe shot, above 1 a risky one. */
  risk: number;
}

export const SHOTS: Record<ShotId, Shot> = {
  top: { v: 2.9, y: FT + 30, k: 0.8, spin: 'top', name: 'Topspin', cost: 0.8, angle: 34, risk: 0.8 },
  flat: { v: 3.7, y: FT + 16, k: 1.15, spin: 'flat', name: 'Flat drive', cost: 1.5, angle: 34, risk: 1.3 },
  drop: { v: 1.9, y: NET - 20, k: 0.7, spin: 'drop', name: 'Drop shot', cost: 0.6, angle: 30, risk: 1.1 },
  lob: { v: 1.7, y: FT + 14, k: 0.5, spin: 'flat', name: 'Lob', cost: 0.6, angle: 30, risk: 0.6 },
  smash: { v: 4.6, y: FT + 34, k: 1.2, spin: 'flat', name: 'Smash', cost: 2, angle: 34, risk: 0.5 },
  slice: { v: 2.5, y: FT + 22, k: 0.6, spin: 'slice', name: 'Slice', cost: 0.5, angle: 32, risk: 0.75 },
  volley: { v: 3.3, y: FT + 46, k: 1, spin: 'flat', name: 'Volley', cost: 0.7, angle: 40, risk: 0.6 },
};

export type ServeId = 'flat' | 'std' | 'kick';

export interface Serve {
  v: number;
  /** Multiplies the toss-timing error. */
  em: number;
  /** How far inside the service line it aims. */
  depth: number;
  spin: Spin;
  name: string;
}

export const SERVES: Record<ServeId, Serve> = {
  flat: { v: 4.1, em: 1.3, depth: 6, spin: 'flat', name: 'Flat serve' },
  std: { v: 3.7, em: 1, depth: 9, spin: 'flat', name: 'Serve' },
  kick: { v: 3.1, em: 0.6, depth: 14, spin: 'top', name: 'Kick serve' },
};
