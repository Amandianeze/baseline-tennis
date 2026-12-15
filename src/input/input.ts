export type Key = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'start' | 'select';

const KEYS: Key[] = ['up', 'down', 'left', 'right', 'a', 'b', 'start', 'select'];

const MAP: Record<string, Key> = {
  ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down',
  ' ': 'a', z: 'a', k: 'a', x: 'b', l: 'b', Enter: 'start', p: 'start', m: 'select',
};

/** The controls for one frame: which buttons are held, and which went down since the last frame. */
export interface Frame {
  held: Record<Key, boolean>;
  hit: Record<Key, boolean>;
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
}

/** Keyboard and on-screen buttons, read once per frame of the game. */
export class Controls {
  private held = {} as Record<Key, boolean>;
  private prev = {} as Record<Key, boolean>;
  // A quick press can start and end inside one frame; `tap` latches it so it is not lost.
  private tap = {} as Record<Key, boolean>;

  constructor(buttons: Iterable<HTMLElement>, onGesture: () => void, onBlur: () => void) {
    const name = (e: KeyboardEvent): Key | undefined => MAP[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = name(e);
      if (!k) return;
      if (!this.held[k]) this.tap[k] = true;
      this.held[k] = true;
      e.preventDefault();
      onGesture();
    });
    addEventListener('keyup', (e) => {
      const k = name(e);
      if (k) this.held[k] = false;
    });
    addEventListener('blur', () => {
      for (const k of KEYS) this.held[k] = false;
      onBlur();
    });
    for (const b of buttons) {
      const k = b.dataset.k as Key;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        onGesture();
        this.tap[k] = true;
        this.held[k] = true;
        b.classList.add('on');
        try {
          b.setPointerCapture(e.pointerId);
        } catch {
          // capture is a nicety; the button still works without it
        }
      });
      const off = (): void => {
        this.held[k] = false;
        b.classList.remove('on');
      };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  /** Press a button from code, as the on-screen menu does when a row is tapped. */
  press(k: Key): void {
    this.tap[k] = true;
  }

  /** Read the controls for the next frame of the game. */
  poll(): Frame {
    const held = {} as Record<Key, boolean>, hit = {} as Record<Key, boolean>;
    for (const k of KEYS) {
      const now = !!this.held[k];
      held[k] = now;
      hit[k] = !!this.tap[k] || (now && !this.prev[k]);
      this.prev[k] = now;
      this.tap[k] = false;
    }
    const dx = ((held.right ? 1 : 0) - (held.left ? 1 : 0)) as -1 | 0 | 1;
    const dy = ((held.down ? 1 : 0) - (held.up ? 1 : 0)) as -1 | 0 | 1;
    return { held, hit, dx, dy };
  }
}
