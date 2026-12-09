// Court geometry in screen pixels. The screen is 160 x 208; y grows towards the near player.
export const W = 160;
export const H = 208;
/** Singles sidelines. */
export const CL = 36;
export const CR = 124;
/** Doubles sidelines (drawn, but out of play). */
export const DL = 26;
export const DR = 134;
/** Far and near baselines. */
export const FT = 22;
export const NB = 186;
export const NET = 104;
/** Far and near service lines. */
export const SF = NET - 42;
export const SN = NET + 42;
/** Net height. */
export const NH = 5;
/** Gravity, in pixels per frame squared. */
export const GR = 0.06;
export const MID = 80;
/** Scales how fast everyone runs. Lower makes the court bigger: more balls out of reach, shorter rallies. */
export const RUN = 0.8;

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
