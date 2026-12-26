// What part of a board you are looking at. It moves the page directly, without redrawing anything in React,
// so panning and zooming stay smooth however much is on the board.
import type { View } from '../../data/store.ts';

const MIN = 0.08;
const MAX = 4;
const DOTS = 26;
const GLIDE = 420;

export interface Spot {
  x: number;
  y: number;
}
export interface Box extends Spot {
  w: number;
  h: number;
}
/** The smallest box around all of these. */
export function around(boxes: Box[]): Box {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}
const limit = (zoom: number) => Math.min(MAX, Math.max(MIN, zoom));

export class Camera {
  x = 80;
  y = 90;
  zoom = 1;
  /** True once it has shown everything that was there when the board was first opened. */
  placed = false;
  #surface?: HTMLElement;
  #world?: HTMLElement;
  #followers = new Set<() => void>();
  #settling?: number;
  #frame = 0;

  attach(surface: HTMLElement, world: HTMLElement) {
    this.#surface = surface;
    this.#world = world;
    this.#draw();
  }
  /** Calls `f` whenever the view changes. */
  follow(f: () => void) {
    this.#followers.add(f);
    return () => void this.#followers.delete(f);
  }
  #draw() {
    const { x, y, zoom } = this;
    if (!this.#surface || !this.#world) return;
    // Moving a ready-made layer is quick, but it is blurry when enlarged, so it is drawn again once the view rests.
    this.#world.style.willChange = 'transform';
    this.#world.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    if (this.#world.style.getPropertyValue('--zoom') !== String(zoom)) this.#world.style.setProperty('--zoom', String(zoom));
    const gap = DOTS * zoom * (zoom < 0.5 ? 4 : 1);
    this.#surface.style.backgroundSize = `${gap}px ${gap}px`;
    this.#surface.style.backgroundPosition = `${x}px ${y}px`;
    clearTimeout(this.#settling);
    this.#settling = window.setTimeout(() => this.#world!.style.removeProperty('will-change'), 160);
    this.#followers.forEach((f) => f());
  }
  get #frameBox() {
    return this.#surface!.getBoundingClientRect();
  }
  toWorld(clientX: number, clientY: number): Spot {
    const { left, top } = this.#frameBox;
    return { x: (clientX - left - this.x) / this.zoom, y: (clientY - top - this.y) / this.zoom };
  }
  /** The middle of what you are looking at. */
  get middle() {
    const { left, top, width, height } = this.#frameBox;
    return this.toWorld(left + width / 2, top + height / 2);
  }
  /** What you are looking at, in a way that means the same on a screen of another size. */
  get view(): View {
    return { ...this.middle, zoom: this.zoom };
  }
  /** Everything on screen, as a box on the board. */
  get seen(): Box {
    const { width, height } = this.#frameBox;
    return { x: -this.x / this.zoom, y: -this.y / this.zoom, w: width / this.zoom, h: height / this.zoom };
  }
  /** Always true before the board has been on screen, because opening it shows everything anyway. */
  sees({ x, y, w, h }: Box) {
    if (!this.#surface) return true;
    const s = this.seen;
    return x + w / 2 > s.x && x + w / 2 < s.x + s.w && y + h / 2 > s.y && y + h / 2 < s.y + s.h;
  }
  /** Stops whatever movement is still going on by itself. */
  stop() {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }
  pan(dx: number, dy: number) {
    this.stop();
    this.#shift(dx, dy);
  }
  #shift(dx: number, dy: number) {
    this.x += dx;
    this.y += dy;
    this.#draw();
  }
  /** Lets go of the board while it is moving, in pixels a millisecond. It slows down by itself. */
  throw(vx: number, vy: number) {
    this.stop();
    let last = performance.now();
    const step = (time: number) => {
      const passed = Math.min(40, time - last);
      last = time;
      const kept = Math.exp(-passed / 240);
      this.#shift(vx * passed, vy * passed);
      [vx, vy] = [vx * kept, vy * kept];
      if (Math.hypot(vx, vy) > 0.02) this.#frame = requestAnimationFrame(step);
    };
    if (Math.hypot(vx, vy) > 0.15) this.#frame = requestAnimationFrame(step);
  }
  /** Zooms while the spot under the pointer stays where it is. Without one, around the middle. */
  zoomBy(factor: number, clientX?: number, clientY?: number) {
    this.stop();
    const { left, top, width, height } = this.#frameBox;
    const [px, py] = [(clientX ?? left + width / 2) - left, (clientY ?? top + height / 2) - top];
    const zoom = limit(this.zoom * factor);
    this.x = px - ((px - this.x) * zoom) / this.zoom;
    this.y = py - ((py - this.y) * zoom) / this.zoom;
    this.zoom = zoom;
    this.#draw();
  }
  /** Goes to a view, smoothly unless it is the first one. */
  goTo(view: View, smooth = this.placed) {
    this.stop();
    const { width, height } = this.#frameBox;
    if (!width) return;
    const show = ({ x, y, zoom }: View) => {
      this.zoom = zoom;
      this.x = width / 2 - x * zoom;
      this.y = height / 2 - y * zoom;
      this.#draw();
    };
    this.placed = true;
    const to = { ...view, zoom: limit(view.zoom) };
    if (!smooth || matchMedia('(prefers-reduced-motion: reduce)').matches) return show(to);
    const from = this.view;
    const start = performance.now();
    const step = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / GLIDE));
      const done = 1 - (1 - t) ** 3;
      const between = (a: number, b: number) => a + (b - a) * done;
      show({ x: between(from.x, to.x), y: between(from.y, to.y), zoom: Math.exp(between(Math.log(from.zoom), Math.log(to.zoom))) });
      this.#frame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    this.#frame = requestAnimationFrame(step);
  }
  zoomTo(factor: number) {
    this.goTo({ ...this.middle, zoom: this.zoom * factor });
  }
  /** Shows all of these, never larger than life. The bottom keeps room for the tools. */
  fit(boxes: Box[]) {
    if (!boxes.length) return;
    const { width, height } = this.#frameBox;
    const all = around(boxes);
    const zoom = limit(Math.min(1, (width - 120) / all.w, (height - 190) / all.h));
    this.goTo({ x: all.x + all.w / 2, y: all.y + all.h / 2 + 30 / zoom, zoom });
  }
}
