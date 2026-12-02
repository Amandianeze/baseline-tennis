import { it } from 'vitest';
import { Match } from '../src/sim/match';
import { OPPONENTS } from '../src/sim/opponents';
import { SURFACE_IDS } from '../src/sim/surfaces';
import { bot } from './bot';

// Not a pass/fail test: prints how a steady bot fares against each opponent, for tuning. Run with `npm run balance`.
it('prints a balance table', () => {
  const rows: string[] = [];
  for (const o of OPPONENTS) {
    let wins = 0, pts = 0, rally = 0, minP = 100, minQ = 100, n = 0, steps = 0;
    for (const surface of SURFACE_IDS) for (let seed = 1; seed <= 8; seed++) {
      const m = new Match({ seed: seed * 101, surface, opponent: o, format: { bestOf: 1, games: 6 } });
      while (!m.finished && steps < 50_000_000) {
        m.step(bot(m));
        m.sfx.length = 0;
        steps++;
        minP = Math.min(minP, m.P.stam);
        minQ = Math.min(minQ, m.Q.stam);
      }
      n++;
      if (m.score.winner === 0) wins++;
      pts += m.stats.side[0].points + m.stats.side[1].points;
      rally += m.stats.longestRally;
    }
    rows.push(`${o.name.padEnd(16)} bot wins ${String(wins).padStart(2)}/${n}  pts/set ${(pts / n).toFixed(0).padStart(3)}  longest rally ${(rally / n).toFixed(1).padStart(5)}  min stamina you ${minP.toFixed(0).padStart(3)} opp ${minQ.toFixed(0).padStart(3)}  mins/set ${(steps / n / 3600).toFixed(1)}`);
  }
  console.log('\n' + rows.join('\n'));
});
