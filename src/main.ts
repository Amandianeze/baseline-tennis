import './style.css';
import { Sound } from './audio/sound';
import { browserStore } from './career/save';
import { Controls } from './input/input';
import { draw } from './render/draw';
import { App, type Dom } from './ui/app';

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

const canvas = $('scr') as HTMLCanvasElement;
const g = canvas.getContext('2d') as CanvasRenderingContext2D;
const dom: Dom = {
  ov: $('ov'), you: $('gYou'), cpu: $('gCpu'), tag: $('tag'), call: $('call'), msg: $('msg'),
  sets: $('sets'), srv: $('srv'), stYou: $('stYou'), stCpu: $('stCpu'), snd: $('snd'),
};

const sound = new Sound();
// Seeds come from outside the simulation, so the simulation itself stays repeatable.
const newSeed = (): number => (Math.random() * 2 ** 32) >>> 0;
const app = new App(dom, sound, browserStore(), newSeed, () => Date.now());
const controls = new Controls(document.querySelectorAll<HTMLElement>('[data-k]'), () => sound.unlock(), () => app.blur());

// The game runs at a fixed 60 steps a second however fast the screen refreshes.
const STEP = 1000 / 60;
let last = performance.now(), acc = 0;
function loop(t: number): void {
  acc += Math.min(100, t - last);
  last = t;
  while (acc >= STEP) {
    app.update(controls.poll());
    acc -= STEP;
  }
  draw(g, app.view);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
