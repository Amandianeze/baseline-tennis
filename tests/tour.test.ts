import { describe, expect, it } from 'vitest';
import { type Store, load, newSave, persist, record } from '../src/career/save';
import { EVENTS, YOU, advance, champion, isChampion, isOver, nextOpponent, roundFormat, startRun } from '../src/career/tour';
import { opponent } from '../src/sim/opponents';
import { newStats } from '../src/sim/stats';

const memory = (): Store & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
};

describe('tour', () => {
  it('draws eight players with you against the weakest', () => {
    for (let e = 0; e < EVENTS.length; e++) {
      const run = startRun(e, 1);
      const names = run.rounds[0].flatMap((t) => [t.a, t.b]);
      expect(new Set(names).size).toBe(8);
      expect(run.rounds[0][0].a).toBe(YOU);
      const weakest = Math.min(...EVENTS[e].draw.map((id) => opponent(id).rating));
      expect(opponent(run.rounds[0][0].b).rating).toBe(weakest);
    }
  });

  it('takes three wins to become champion', () => {
    const run = startRun(0, 42);
    advance(run, true, '6–3');
    expect(run.round).toBe(1);
    expect(run.rounds[0].every((t) => t.winner)).toBe(true);
    expect(run.rounds[1][0].a).toBe(YOU);
    advance(run, true, '6–4');
    expect(run.rounds[2]).toHaveLength(1);
    expect(isChampion(run)).toBe(false);
    advance(run, true, '4–2 4–1');
    expect(isChampion(run)).toBe(true);
    expect(champion(run)).toBe(YOU);
    expect(nextOpponent(run)).toBeNull();
  });

  it('plays the event out without you after a loss', () => {
    const run = startRun(1, 9);
    advance(run, true, '6–3');
    advance(run, false, '4–6');
    expect(run.out).toBe(true);
    expect(isOver(run)).toBe(true);
    expect(isChampion(run)).toBe(false);
    expect(champion(run)).not.toBe(YOU);
    expect(champion(run)).toBeTruthy();
    advance(run, true, '6–0'); // no effect once the event is over
    expect(run.out).toBe(true);
  });

  it('simulates the same results from the same seed', () => {
    const a = startRun(2, 77), b = startRun(2, 77);
    advance(a, true, '6–1'); advance(b, true, '6–1');
    expect(b).toEqual(a);
  });

  it('makes the same opponent harder in later events', () => {
    const early = nextOpponent(startRun(0, 1)), late = nextOpponent(startRun(1, 1));
    expect(early?.id).toBe(late?.id);
    expect(late!.err).toBeLessThan(early!.err);
  });

  it('plays one set early and best of three in the final', () => {
    expect(roundFormat(0).bestOf).toBe(1);
    expect(roundFormat(2).bestOf).toBe(3);
  });
});

describe('save', () => {
  it('round-trips through storage', () => {
    const store = memory(), s = newSave();
    s.unlocked = 3; s.titles[1] = 2; s.run = startRun(2, 5);
    record(s, { opp: 'marsh', won: true, score: '6–2', where: 'Exhibition', date: 1 }, newStats());
    persist(store, s);
    expect(load(store)).toEqual(s);
  });

  it('starts fresh from missing, corrupt or foreign data', () => {
    expect(load(null)).toEqual(newSave());
    const store = memory();
    store.data['baseline-save-v1'] = '{nope';
    expect(load(store)).toEqual(newSave());
    store.data['baseline-save-v1'] = JSON.stringify({ v: 99, unlocked: 4 });
    expect(load(store).unlocked).toBe(1);
  });

  it('keeps the old sound setting and caps the history', () => {
    const store = memory();
    store.data['baseline-sound'] = '0';
    expect(load(store).sound).toBe(false);
    const s = newSave();
    for (let i = 0; i < 30; i++) record(s, { opp: 'tansy', won: i % 2 === 0, score: '6–0', where: 'Exhibition', date: i }, newStats());
    expect(s.history).toHaveLength(20);
    expect(s.history[0].date).toBe(29);
    expect(s.career.played).toBe(30);
    expect(s.career.won).toBe(15);
  });
});
