import type { Sfx } from '../sim/match';

export type Cue = Sfx | 'start' | 'pause' | 'move' | 'ok' | 'back';

interface ToneOpts {
  at?: number;
  type?: OscillatorType;
  to?: number;
  vol?: number;
}

/** Every sound is generated in the browser; there are no audio files. */
export class Sound {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;

  /** Browsers only allow sound after a key press or tap, so call this from one. */
  unlock(): void {
    try {
      if (!this.ac) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ac = new Ctx();
        this.master = this.ac.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(this.ac.destination);
      }
      if (this.ac.state === 'suspended') void this.ac.resume();
    } catch {
      // No audio support: the game is silent.
    }
  }

  get on(): boolean {
    return !this.muted;
  }

  set on(v: boolean) {
    this.muted = !v;
    if (this.master) this.master.gain.value = v ? 1 : 0;
  }

  private tone(f: number, d: number, o: ToneOpts = {}): void {
    const ac = this.ac, master = this.master;
    if (!ac || !master) return;
    try {
      const t = ac.currentTime + (o.at ?? 0), s = ac.createOscillator(), v = ac.createGain();
      s.type = o.type ?? 'square';
      s.frequency.setValueAtTime(f, t);
      if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d);
      v.gain.setValueAtTime(o.vol ?? 0.04, t);
      v.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(v);
      v.connect(master);
      s.start(t);
      s.stop(t + d + 0.02);
    } catch {
      // ignore a failed note
    }
  }

  private hiss(d: number, vol: number): void {
    const ac = this.ac, master = this.master;
    if (!ac || !master) return;
    try {
      const n = Math.floor(ac.sampleRate * d), bf = ac.createBuffer(1, n, ac.sampleRate), a = bf.getChannelData(0);
      for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = ac.createBufferSource(), v = ac.createGain();
      s.buffer = bf;
      v.gain.value = vol;
      s.connect(v);
      v.connect(master);
      s.start();
    } catch {
      // ignore a failed noise burst
    }
  }

  private tune(notes: number[], step: number): void {
    notes.forEach((f, i) => {
      if (f) this.tone(f, step * 0.9, { at: i * step });
    });
  }

  play(cue: Cue): void {
    switch (cue) {
      case 'hit': this.hiss(0.03, 0.07); this.tone(620, 0.07, { to: 300 }); break;
      case 'cpu': this.hiss(0.03, 0.06); this.tone(480, 0.07, { to: 240 }); break;
      case 'smash': this.hiss(0.09, 0.12); this.tone(900, 0.14, { to: 160, vol: 0.06 }); break;
      case 'bounce': this.tone(170, 0.05, { type: 'triangle', vol: 0.09 }); break;
      case 'net': this.hiss(0.14, 0.05); this.tone(110, 0.12, { type: 'triangle', vol: 0.08 }); break;
      case 'toss': this.tone(520, 0.09, { to: 780, vol: 0.025 }); break;
      case 'fault': this.tone(200, 0.15, { vol: 0.05 }); break;
      case 'win': this.tune([659, 880], 0.09); break;
      case 'lose': this.tune([330, 247], 0.11); break;
      case 'game': this.tune([523, 659, 784, 1047], 0.09); break;
      case 'lgame': this.tune([392, 330, 262, 196], 0.11); break;
      case 'start': this.tune([523, 0, 523, 659, 784, 0, 659, 784, 1047], 0.1); break;
      case 'mwin': this.tune([523, 659, 784, 1047, 0, 784, 1047, 1319, 1319], 0.12); break;
      case 'mlose': this.tune([392, 370, 349, 330, 0, 262, 196], 0.16); break;
      case 'pause': this.tune([784, 523], 0.06); break;
      case 'move': this.tone(660, 0.03, { vol: 0.025 }); break;
      case 'ok': this.tune([660, 990], 0.05); break;
      case 'back': this.tune([494, 330], 0.05); break;
    }
  }
}
