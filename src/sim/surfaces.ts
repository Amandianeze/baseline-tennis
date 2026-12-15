import type { Spin } from './shots';

export type SurfaceId = 'grass' | 'clay' | 'hard';

export interface Surface {
  id: SurfaceId;
  name: string;
  blurb: string;
  /** Multiplies the ball's speed along the court at a bounce. */
  pace: number;
  /** Multiplies how high the ball comes up off a bounce. */
  kick: number;
  /** Four tones, lightest to darkest: lines, court, surround, ink. */
  pal: { hi: string; lt: string; md: string; dk: string };
}

export const SURFACES: Record<SurfaceId, Surface> = {
  grass: {
    id: 'grass', name: 'Grass', blurb: 'Fast and low', pace: 1.06, kick: 0.84,
    pal: { hi: '#e6efc4', lt: '#a9c26a', md: '#5f8a48', dk: '#1b3524' },
  },
  clay: {
    id: 'clay', name: 'Clay', blurb: 'Slow and high', pace: 0.86, kick: 1.12,
    pal: { hi: '#f6e6cc', lt: '#dc9460', md: '#ae5f3b', dk: '#3a1c13' },
  },
  hard: {
    id: 'hard', name: 'Hard', blurb: 'True bounce', pace: 1, kick: 1,
    pal: { hi: '#e6effb', lt: '#77a3d8', md: '#40699f', dk: '#14233f' },
  },
};

export const SURFACE_IDS: SurfaceId[] = ['hard', 'clay', 'grass'];

// What each spin does at the bounce on a neutral court: [speed kept, height kept].
const BOUNCE: Record<Spin, [number, number]> = {
  top: [1, 0.72],
  flat: [0.9, 0.62],
  drop: [0.55, 0.45],
  slice: [0.84, 0.36],
};

/** Speed and height kept at a bounce for a spin on a surface. */
export function bounceFactors(spin: Spin, surface: Surface): [number, number] {
  const [h, v] = BOUNCE[spin];
  return [Math.min(1.04, h * surface.pace), Math.min(0.9, v * surface.kick)];
}
