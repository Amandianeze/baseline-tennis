import type { Cue, Sound } from '../audio/sound';
import { type Save, type Store, load, newSave, persist, record } from '../career/save';
import { EVENTS, ROUND_NAMES, ROUND_SHORT, type Run, advance, isChampion, isOver, label, nextOpponent, roundFormat, startRun } from '../career/tour';
import type { Frame } from '../input/input';
import { Match } from '../sim/match';
import { OPPONENTS, type Profile, opponent, surname, tune } from '../sim/opponents';
import { type Format, callText, formatName, setLine } from '../sim/scoring';
import { firstServePct } from '../sim/stats';
import { SURFACES, SURFACE_IDS, type SurfaceId } from '../sim/surfaces';

type Line = string | { t: string; c: string };

interface Item {
  label: string;
  /** What A does on this row. */
  go?: () => void;
  /** What left and right do on this row, for rows that hold a setting. */
  adj?: (d: number) => void;
  off?: boolean;
}

interface Screen {
  title: string;
  big?: boolean;
  lines: Line[];
  items: Item[];
  back?: () => void;
  hint?: string;
}

/** One match about to be played, or being played. */
interface Bout {
  opp: Profile;
  surface: SurfaceId;
  format: Format;
  where: string;
  tour: boolean;
}

export interface Dom {
  ov: HTMLElement;
  you: HTMLElement;
  cpu: HTMLElement;
  tag: HTMLElement;
  call: HTMLElement;
  msg: HTMLElement;
  sets: HTMLElement;
  srv: HTMLElement;
  stYou: HTMLElement;
  stCpu: HTMLElement;
  snd: HTMLElement;
}

const LEVELS = [{ name: 'EASY', d: -0.5 }, { name: 'MEDIUM', d: 0 }, { name: 'HARD', d: 0.5 }];
const HINT = 'A select · B back';
const cycle = (i: number, d: number, n: number): number => (i + d + n) % n;
const put = (el: HTMLElement, text: string): void => {
  if (el.textContent !== text) el.textContent = text;
};

/** Menus, the tour, and the match in play: everything between the controls and the simulation. */
export class App {
  private save: Save;
  private match: Match | null = null;
  private bout: Bout | null = null;
  /** An idle court shown behind the menus. */
  private backdrop: Match;
  private screen: Screen | null = null;
  private sel = 0;

  constructor(
    private readonly dom: Dom,
    private readonly sound: Sound,
    private readonly store: Store | null,
    private readonly newSeed: () => number,
    private readonly now: () => number,
  ) {
    this.save = load(store);
    this.sound.on = this.save.sound;
    put(dom.snd, this.save.sound ? 'Sound on' : 'Sound off');
    this.backdrop = this.idleCourt('hard');
    this.title();
  }

  /** The match to draw this frame. */
  get view(): Match {
    return this.match ?? this.backdrop;
  }

  // ---------- frame

  update(f: Frame): void {
    if (f.hit.select) this.toggleSound();
    if (this.screen) this.menu(f);
    else if (this.match) {
      if (f.hit.start) this.pause();
      else {
        const m = this.match;
        m.step({ dx: f.dx, dy: f.dy, a: f.hit.a, b: f.hit.b, hold: f.held.a });
        for (const s of m.sfx) this.sound.play(s);
        m.sfx.length = 0;
        if (m.finished) this.finish();
      }
    }
    this.hud();
  }

  /** The window lost focus: don't let a point play on unattended. */
  blur(): void {
    if (this.match && !this.screen) this.pause();
  }

  private menu(f: Frame): void {
    const s = this.screen as Screen, n = s.items.length;
    const dir = (f.hit.down ? 1 : 0) - (f.hit.up ? 1 : 0);
    if (dir && n) {
      let i = this.sel;
      do i = cycle(i, dir, n); while (s.items[i].off && i !== this.sel);
      if (i !== this.sel) {
        this.sel = i;
        this.cue('move');
        this.render();
      }
    }
    const item = s.items[this.sel];
    const turn = (f.hit.right ? 1 : 0) - (f.hit.left ? 1 : 0);
    if (turn && item?.adj) {
      this.cue('move');
      item.adj(turn);
    } else if (f.hit.a || f.hit.start) this.activate();
    else if (f.hit.b && s.back) {
      this.cue('back');
      s.back();
    }
  }

  private activate(): void {
    const item = this.screen?.items[this.sel];
    if (!item || item.off) return;
    this.cue('ok');
    if (item.go) item.go();
    else item.adj?.(1);
  }

  private cue(c: Cue): void {
    this.sound.play(c);
  }

  private toggleSound(): void {
    this.save.sound = !this.save.sound;
    this.sound.on = this.save.sound;
    put(this.dom.snd, this.save.sound ? 'Sound on' : 'Sound off');
    this.commit();
  }

  private commit(): void {
    persist(this.store, this.save);
  }

  // ---------- drawing the menus and the scoreboard

  private show(s: Screen | null, sel = 0): void {
    this.screen = s;
    this.sel = sel;
    if (s) while (s.items[this.sel]?.off && this.sel < s.items.length - 1) this.sel++;
    this.render();
  }

  private render(): void {
    const ov = this.dom.ov, s = this.screen;
    ov.hidden = !s;
    ov.replaceChildren();
    if (!s) return;
    const add = (cls: string, text: string, tag = 'div'): HTMLElement => {
      const el = document.createElement(tag);
      el.className = cls;
      el.textContent = text;
      ov.append(el);
      return el;
    };
    add(s.big ? 't big' : 't', s.title);
    if (s.lines.length) {
      const box = add('bd', '');
      for (const l of s.lines) {
        const el = document.createElement('div');
        if (typeof l === 'string') el.textContent = l;
        else {
          el.textContent = l.t;
          el.className = l.c;
        }
        box.append(el);
      }
    }
    s.items.forEach((it, i) => {
      const on = i === this.sel;
      const b = add(on ? 'mi on' : 'mi', `${on ? '>' : ' '} ${it.label}${it.adj && on ? ' <>' : ''}`, 'button') as HTMLButtonElement;
      b.type = 'button';
      b.disabled = !!it.off;
      b.addEventListener('click', () => {
        this.sel = i;
        this.activate();
      });
    });
    if (s.hint) add('p', s.hint);
  }

  private hud(): void {
    const d = this.dom, m = this.view, sc = m.score, tag = m.L.tag;
    put(d.you, String(sc.games[0]));
    put(d.cpu, String(sc.games[1]));
    put(d.tag, this.match ? tag : 'CPU');
    put(d.call, callText(sc, tag));
    put(d.msg, this.match ? m.msg : '');
    put(d.sets, sc.sets.length ? setLine(sc, ' ') : sc.format.bestOf === 1 ? '1 set' : 'Best of 3');
    put(d.srv, `${m.server ? tag : 'You'} serve${m.serveNo === 2 ? ' · 2nd' : ''}`);
    this.bar(d.stYou, m.P.stam);
    this.bar(d.stCpu, m.Q.stam);
  }

  private bar(el: HTMLElement, stam: number): void {
    const w = `${Math.round(stam)}%`;
    if (el.style.width !== w) el.style.width = w;
    el.classList.toggle('low', stam < 50);
  }

  private idleCourt(surface: SurfaceId): Match {
    return new Match({ seed: 1, surface, opponent: OPPONENTS[0], format: { bestOf: 1, games: 6 } });
  }

  private court(surface: SurfaceId): void {
    this.match = null;
    if (this.backdrop.cfg.surface !== surface) this.backdrop = this.idleCourt(surface);
  }

  // ---------- screens

  private title(): void {
    this.court(this.backdrop.cfg.surface);
    const run = this.save.run;
    this.show({
      title: 'BASELINE', big: true, lines: ['pocket tennis'], hint: 'A select',
      items: [
        { label: run && !isOver(run) ? 'CONTINUE TOUR' : 'TOUR', go: () => this.tour() },
        { label: 'EXHIBITION', go: () => this.exhibition() },
        { label: 'RECORDS', go: () => this.records() },
      ],
    });
  }

  private tour(): void {
    const { save } = this, run = save.run;
    const live = run && !isOver(run) ? run.event : -1;
    this.show({
      title: 'TOUR', lines: ['Win an event to open the next.'], hint: HINT, back: () => this.title(),
      items: EVENTS.map((ev, i) => {
        const locked = i >= save.unlocked, won = save.titles[i];
        const note = locked ? ' -LOCKED-' : i === live ? ` ${ROUND_SHORT[(run as Run).round]}` : won ? ` *${won}` : '';
        return { label: ev.name.toUpperCase() + note, off: locked, go: () => this.enter(i) };
      }),
    }, Math.max(0, live));
  }

  private enter(event: number): void {
    const run = this.save.run;
    if (run && !isOver(run) && run.event !== event) {
      this.show({
        title: 'LEAVE EVENT?', hint: HINT, back: () => this.tour(),
        lines: [`You are still in the ${EVENTS[run.event].name}. Starting another event gives up your place.`],
        items: [{ label: 'STAY', go: () => this.tour() }, { label: 'LEAVE', go: () => this.begin(event) }],
      });
    } else if (run && !isOver(run)) this.bracket();
    else this.begin(event);
  }

  private begin(event: number): void {
    this.save.run = startRun(event, this.newSeed());
    this.commit();
    this.bracket();
  }

  private bracket(): void {
    const run = this.save.run as Run, ev = EVENTS[run.event], surf = SURFACES[ev.surface];
    this.court(ev.surface);
    const lines: Line[] = [`${surf.name} court · ${surf.blurb.toLowerCase()}`];
    run.rounds.forEach((ties, r) => {
      lines.push({ t: ROUND_NAMES[r].toUpperCase() + (r < 2 ? 'S' : ''), c: 'hd' });
      for (const t of ties) {
        const mine = t.a === 'you' || t.b === 'you';
        const loser = t.winner === t.a ? t.b : t.a;
        const text = t.winner ? `${label(t.winner)} d ${label(loser)} ${t.score ?? ''}` : `${label(t.a)} v ${label(t.b)}`;
        lines.push(mine ? { t: text, c: 'me' } : text);
      }
    });
    const opp = nextOpponent(run);
    const items: Item[] = [];
    if (opp) {
      items.push({
        label: `PLAY ${ROUND_SHORT[run.round]} v ${surname(opp).toUpperCase()}`,
        go: () => this.intro({ opp, surface: ev.surface, format: roundFormat(run.round), where: `${ev.name} ${ROUND_SHORT[run.round]}`, tour: true }, () => this.bracket()),
      });
    } else {
      lines.push({ t: isChampion(run) ? 'YOU ARE THE CHAMPION' : 'KNOCKED OUT', c: 'hd' });
      if (!isChampion(run)) items.push({ label: 'TRY AGAIN', go: () => this.begin(run.event) });
    }
    items.push({ label: 'TOUR', go: () => this.tour() });
    this.show({ title: ev.name.toUpperCase(), lines, items, back: () => this.tour() });
  }

  private exhibition(sel = 4): void {
    const ex = this.save.ex;
    const oi = Math.max(0, OPPONENTS.findIndex((o) => o.id === ex.opp)), opp = OPPONENTS[oi];
    const again = (row: number) => (): void => {
      this.commit();
      this.exhibition(row);
    };
    this.court(ex.surface);
    this.show({
      title: 'EXHIBITION', hint: 'Left/right change · A play', back: () => this.title(),
      lines: [opp.style, SURFACES[ex.surface].blurb],
      items: [
        { label: `VS ${surname(opp).toUpperCase()}`, adj: (d) => { ex.opp = OPPONENTS[cycle(oi, d, OPPONENTS.length)].id; again(0)(); } },
        { label: `COURT ${SURFACES[ex.surface].name.toUpperCase()}`, adj: (d) => { ex.surface = SURFACE_IDS[cycle(SURFACE_IDS.indexOf(ex.surface), d, SURFACE_IDS.length)]; again(1)(); } },
        { label: `LEVEL ${LEVELS[ex.level].name}`, adj: (d) => { ex.level = cycle(ex.level, d, LEVELS.length); again(2)(); } },
        { label: ex.long ? 'BEST OF 3 SETS' : 'ONE SET', adj: () => { ex.long = !ex.long; again(3)(); } },
        {
          label: 'PLAY',
          go: () => this.intro({
            opp: tune(opp, LEVELS[ex.level].d), surface: ex.surface, format: { bestOf: ex.long ? 3 : 1, games: 6 }, where: 'Exhibition', tour: false,
          }, () => this.exhibition()),
        },
      ],
    }, sel);
  }

  private intro(bout: Bout, back: () => void): void {
    this.court(bout.surface);
    this.show({
      title: bout.opp.name.toUpperCase(), hint: HINT, back,
      lines: [{ t: bout.opp.style.toUpperCase(), c: 'hd' }, bout.opp.blurb, { t: bout.where.toUpperCase(), c: 'hd' }, `${SURFACES[bout.surface].name} court · ${formatName(bout.format).toLowerCase()}`],
      items: [{ label: 'PLAY', go: () => this.play(bout) }],
    });
  }

  private records(): void {
    const { career: c, titles, history } = this.save;
    const lines: Line[] = [
      `Matches  ${c.won} won, ${c.played - c.won} lost`,
      `Titles   ${titles.reduce((a, b) => a + b, 0)}`,
      `Aces ${c.aces} · Winners ${c.winners}`,
      `Longest rally ${c.longestRally}`,
    ];
    if (history.length) lines.push({ t: 'RECENT', c: 'hd' });
    for (const h of history.slice(0, 6)) lines.push(`${h.won ? 'W' : 'L'} ${surname(opponent(h.opp)).toUpperCase()} ${h.score}`);
    this.show({
      title: 'RECORDS', lines, hint: HINT, back: () => this.title(),
      items: [{ label: 'BACK', go: () => this.title() }, { label: 'ERASE SAVE', go: () => this.erase() }],
    });
  }

  private erase(): void {
    this.show({
      title: 'ERASE SAVE?', hint: HINT, back: () => this.records(),
      lines: ['This clears your tour progress, titles and records. It cannot be undone.'],
      items: [
        { label: 'KEEP', go: () => this.records() },
        { label: 'ERASE', go: () => { this.save = { ...newSave(), sound: this.save.sound }; this.commit(); this.title(); } },
      ],
    });
  }

  // ---------- playing

  private play(bout: Bout): void {
    this.bout = bout;
    this.match = new Match({ seed: this.newSeed(), surface: bout.surface, opponent: bout.opp, format: bout.format });
    this.show(null);
    this.cue('start');
  }

  private pause(): void {
    const tour = !!this.bout?.tour;
    this.cue('pause');
    const resume = (): void => this.show(null);
    this.show({
      title: 'PAUSED', hint: 'START resume', back: resume,
      lines: tour ? ['Retiring counts as a loss.'] : [],
      items: [{ label: 'RESUME', go: resume }, { label: tour ? 'RETIRE' : 'QUIT MATCH', go: () => this.quit() }],
    });
  }

  private quit(): void {
    const bout = this.bout as Bout, m = this.match as Match;
    if (!bout.tour) return this.title();
    record(this.save, { opp: bout.opp.id, won: false, score: 'ret.', where: bout.where, date: this.now() }, m.stats);
    if (this.save.run) advance(this.save.run, false, 'ret.');
    this.commit();
    this.bracket();
  }

  private finish(): void {
    const m = this.match as Match, bout = this.bout as Bout, { save } = this;
    const won = m.score.winner === 0, score = setLine(m.score, ' ');
    record(save, { opp: bout.opp.id, won, score, where: bout.where, date: this.now() }, m.stats);
    const run = save.run;
    if (bout.tour && run) {
      advance(run, won, score);
      if (isChampion(run)) {
        save.titles[run.event]++;
        save.unlocked = Math.max(save.unlocked, Math.min(EVENTS.length, run.event + 2));
      }
    }
    this.commit();
    const [a, b] = m.stats.side;
    const row = (name: string, x: number | string, y: number | string): Line =>
      ({ t: name.padEnd(9) + String(x).padStart(4) + String(y).padStart(5), c: 'pre' });
    this.show({
      title: won ? 'YOU WIN' : `${bout.opp.tag} WINS`, hint: 'A continue',
      lines: [
        score,
        row('', 'YOU', bout.opp.tag),
        row('POINTS', a.points, b.points),
        row('ACES', a.aces, b.aces),
        row('DBL FLTS', a.doubleFaults, b.doubleFaults),
        row('WINNERS', a.winners, b.winners),
        row('ERRORS', a.errors, b.errors),
        row('1ST SRV %', firstServePct(a), firstServePct(b)),
        `Longest rally ${m.stats.longestRally}`,
      ],
      items: bout.tour
        ? [{ label: 'CONTINUE', go: () => this.bracket() }]
        : [{ label: 'REMATCH', go: () => this.play(bout) }, { label: 'MENU', go: () => this.title() }],
    });
  }
}
