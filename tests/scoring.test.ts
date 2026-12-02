import { describe, expect, it } from 'vitest';
import { type Format, type Score, type Side, awardPoint, callText, deuceCourt, newScore, serverFor } from '../src/sim/scoring';

const SET: Format = { bestOf: 1, games: 6 };
const win = (s: Score, w: Side, n: number) => { for (let i = 0; i < n; i++) awardPoint(s, w); };
const games = (s: Score, w: Side, n: number) => win(s, w, 4 * n);

describe('scoring', () => {
  it('calls the points of a game', () => {
    const s = newScore(SET);
    expect(callText(s, 'TAN')).toBe('0–0');
    win(s, 0, 1); expect(callText(s, 'TAN')).toBe('15–0');
    win(s, 1, 3); expect(callText(s, 'TAN')).toBe('15–40');
    win(s, 0, 2); expect(callText(s, 'TAN')).toBe('Deuce');
    win(s, 1, 1); expect(callText(s, 'TAN')).toBe('Adv TAN');
    win(s, 0, 2); expect(callText(s, 'TAN')).toBe('Adv you');
  });

  it('needs a two-point lead to win a game from deuce', () => {
    const s = newScore(SET);
    win(s, 0, 3); win(s, 1, 3);
    expect(awardPoint(s, 0).game).toBe(false);
    expect(awardPoint(s, 1).game).toBe(false);
    awardPoint(s, 0);
    expect(awardPoint(s, 0).game).toBe(true);
    expect(s.games).toEqual([1, 0]);
  });

  it('alternates the server each game and the court each point', () => {
    const s = newScore(SET, 0);
    expect(serverFor(s)).toBe(0);
    expect(deuceCourt(s)).toBe(true);
    win(s, 0, 1);
    expect(deuceCourt(s)).toBe(false);
    win(s, 0, 3);
    expect(serverFor(s)).toBe(1);
  });

  it('says to change ends after odd games', () => {
    const s = newScore(SET);
    win(s, 0, 3);
    expect(awardPoint(s, 0).changeEnds).toBe(true);
    win(s, 0, 3);
    expect(awardPoint(s, 0).changeEnds).toBe(false);
  });

  it('wins a set 6–4 but plays on at 6–5', () => {
    const a = newScore({ bestOf: 3, games: 6 });
    games(a, 0, 5); games(a, 1, 4); games(a, 0, 1);
    expect(a.sets).toEqual([[6, 4]]);
    expect(a.winner).toBeNull();

    const b = newScore(SET);
    games(b, 0, 5); games(b, 1, 5); games(b, 0, 1);
    expect(b.sets).toEqual([]);
    games(b, 0, 1);
    expect(b.sets).toEqual([[7, 5]]);
    expect(b.winner).toBe(0);
  });

  it('plays a tiebreak at 6–6, to 7 with a two-point lead', () => {
    const s = newScore({ bestOf: 3, games: 6 }, 0);
    games(s, 0, 5); games(s, 1, 5); games(s, 0, 1);
    win(s, 1, 3);
    expect(awardPoint(s, 1).tiebreak).toBe(true);
    expect(s.tb).toBe(true);
    // 12 games have been played, so the first server serves first again
    expect(s.tbFirst).toBe(0);
    // serve order: one point, then two each
    const order: Side[] = [];
    for (let i = 0; i < 6; i++) { order.push(serverFor(s)); awardPoint(s, (i % 2) as Side); }
    expect(order).toEqual([0, 1, 1, 0, 0, 1]);
    expect(callText(s, 'TAN')).toBe('TB 3–3');
    win(s, 0, 3); win(s, 1, 3); // 6–6
    expect(s.tb).toBe(true);
    win(s, 0, 2);
    expect(s.sets).toEqual([[7, 6]]);
    expect(s.tb).toBe(false);
    // whoever received first in the tiebreak serves first in the next set
    expect(serverFor(s)).toBe(1);
  });

  it('plays short sets with a tiebreak at 4–4', () => {
    const s = newScore({ bestOf: 3, games: 4 });
    games(s, 0, 3); games(s, 1, 3); games(s, 0, 1);
    expect(s.sets).toEqual([]);
    win(s, 1, 3);
    expect(awardPoint(s, 1).tiebreak).toBe(true);
  });

  it('ends a best-of-three match at two sets and ignores later points', () => {
    const s = newScore({ bestOf: 3, games: 6 });
    games(s, 1, 6); games(s, 0, 6);
    expect(s.winner).toBeNull();
    games(s, 1, 5);
    win(s, 1, 3);
    const r = awardPoint(s, 1);
    expect(r.match).toBe(true);
    expect(s.winner).toBe(1);
    expect(s.sets).toEqual([[0, 6], [6, 0], [0, 6]]);
    awardPoint(s, 0);
    expect(s.pts).toEqual([0, 0]);
  });
});
