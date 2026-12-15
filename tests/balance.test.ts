import { beforeAll, describe, expect, it } from 'vitest';
import { Match } from '../src/sim/match';
import { OPPONENTS } from '../src/sim/opponents';
import { SURFACE_IDS } from '../src/sim/surfaces';
import { type BotSpec, makeBot, playOut } from './bot';

// The balance gate. Bots standing in for players of different skill play every opponent, and the
// results have to keep the shape the game is designed to have. Everything is seeded, so a failure
// here is a real change in how the game plays, never noise. `npm run balance` prints the table.

/** The skill ladder: a novice who only hits topspin, then players who use every shot, with better timing and reactions at each step. Frames are sixtieths of a second. */
const LADDER: Record<string, BotSpec> = {
  novice: { jitter: 8, react: 18, shots: 'top' },
  club: { jitter: 6, react: 14, shots: 'all' },
  pro: { jitter: 2, react: 10, shots: 'all' },
};
/** One good player four ways: three who only ever hit one shot, and one who uses them all. */
const STYLES: Record<string, BotSpec> = {
  'only topspin': { jitter: 3, react: 12, shots: 'top' },
  'only flat': { jitter: 3, react: 12, shots: 'flat' },
  'only slice': { jitter: 3, react: 12, shots: 'slice' },
  'all shots': { jitter: 3, react: 12, shots: 'all' },
};
const BOTS = { ...LADDER, ...STYLES };
const SEEDS = 8, SETS = SURFACE_IDS.length * SEEDS;
const TOP_HALF = ['vandermeer', 'roque', 'ishii', 'voss'];
/** The fourth and fifth of the eight by rating. */
const MID_TIER = ['okafor', 'vandermeer'];

interface Cell {
  wins: number;
  minutes: number;
  shots: number;
}
const table: Record<string, Record<string, Cell>> = {};
const wins = (bot: string, opps: string[]): number => opps.reduce((n, o) => n + table[bot][o].wins, 0);

beforeAll(() => {
  for (const [name, spec] of Object.entries(BOTS)) {
    table[name] = {};
    for (const o of OPPONENTS) {
      let won = 0, steps = 0, points = 0, hits = 0;
      for (const surface of SURFACE_IDS) for (let seed = 1; seed <= SEEDS; seed++) {
        const m = new Match({ seed: seed * 101, surface, opponent: o, format: { bestOf: 1, games: 6 } });
        const play = makeBot(spec, seed * 7 + 1);
        let last = 0;
        steps += playOut(m, (mm) => {
          if (mm.rally > last) hits += mm.rally - last;
          last = mm.rally;
          return play(mm);
        });
        if (m.score.winner === 0) won++;
        points += m.stats.side[0].points + m.stats.side[1].points;
      }
      table[name][o.id] = { wins: won, minutes: steps / SETS / 3600, shots: hits / points };
    }
  }
  const head = ''.padEnd(13) + OPPONENTS.map((o) => o.tag.padStart(5)).join('');
  const rows = (f: (c: Cell) => string): string =>
    Object.keys(BOTS).map((b) => b.padEnd(13) + OPPONENTS.map((o) => f(table[b][o.id]).padStart(5)).join('')).join('\n');
  console.log(`\nSets won out of ${SETS}\n${head}\n${rows((c) => String(c.wins))}\n\nMinutes per set\n${head}\n${rows((c) => c.minutes.toFixed(1))}\n\nShots per point\n${head}\n${rows((c) => c.shots.toFixed(1))}\n`);
}, 600_000);

describe('balance', () => {
  it('one shot is not enough against the top half', () => {
    for (const style of ['only topspin', 'only flat', 'only slice']) {
      expect(wins(style, TOP_HALF), style).toBeLessThan(TOP_HALF.length * SETS / 2);
      for (const o of TOP_HALF) expect(table[style][o].wins, `${style} v ${o}`).toBeLessThanOrEqual(table['all shots'][o].wins);
    }
  });

  it('the same player using every shot beats the top half', () => {
    expect(wins('all shots', TOP_HALF)).toBeGreaterThan(TOP_HALF.length * SETS / 2);
    for (const o of TOP_HALF) expect(table['all shots'][o].wins, o).toBeGreaterThanOrEqual(SETS / 4);
  });

  it('better timing and reactions win more, against everyone', () => {
    for (const o of OPPONENTS) {
      const [n, c, p] = ['novice', 'club', 'pro'].map((b) => table[b][o.id].wins);
      expect(c, `club v ${o.id}`).toBeGreaterThanOrEqual(n - 2);
      expect(p, `pro v ${o.id}`).toBeGreaterThanOrEqual(c - 2);
      expect(p, `pro v ${o.id}`).toBeGreaterThanOrEqual(SETS / 2);
    }
    expect(table.novice.tansy.wins).toBeGreaterThanOrEqual(SETS * 0.75);
    expect(wins('novice', TOP_HALF)).toBe(0);
  });

  it('a club player wins about half against the middle of the tour', () => {
    const share = wins('club', MID_TIER) / (MID_TIER.length * SETS);
    expect(share).toBeGreaterThanOrEqual(0.3);
    expect(share).toBeLessThanOrEqual(0.7);
    for (const o of MID_TIER) {
      expect(table.club[o].wins, o).toBeGreaterThan(0);
      expect(table.club[o].wins, o).toBeLessThan(SETS);
    }
  });

  it('a set lasts four to six minutes on average, and never drags', () => {
    const cells = Object.keys(LADDER).flatMap((b) => Object.values(table[b]));
    const mean = cells.reduce((n, c) => n + c.minutes, 0) / cells.length;
    expect(mean).toBeGreaterThanOrEqual(4);
    expect(mean).toBeLessThanOrEqual(6);
    for (const c of cells) expect(c.minutes).toBeLessThanOrEqual(12);
  });
});
