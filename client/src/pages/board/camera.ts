// What part of a board you are looking at. It moves the page directly, without redrawing anything in React, so panning and
// zooming stay smooth however much is on the board. A board is a sheet with edges, and the view can't leave it.
import type { View } from '../../data/store.ts';

const CLOSEST = 4;
/** How far past the edge of the sheet you can look, in pixels. */
const BEYOND = 90;
/** The space between dots on the sheet, and how close together or far apart they may come on screen. */
const DOTS = 26;
const NARROW = 20;
const WIDE = 48;
const GLIDE = 380;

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
export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** The sheet leaves this much room around everything on it, and is never smaller than this. */
const ROOM = 1000;
const LEAST = { w: 4800, h: 3000 };
const STEP = 400;
/** The sheet for these things. It grows in steps, so it doesn't change with every move. */
export function sheetFor(boxes: Box[]): Box {
  const all = boxes.length ? around(boxes) : { x: 0, y: 0, w: 0, h: 0 };
  const side = (from: number, size: number, least: number) => {
    const room = Math.max(ROOM, (least - size) / 2);
    const start = Math.floor((from - room) / STEP) * STEP;
    return [start, Math.ceil((from + size + room) / STEP) * STEP - start] as const;
  };
  const [x, w] = side(all.x, all.w, LEAST.w);
  const [y, h] = side(all.y, all.h, LEAST.h);
  return { x, y, w, h };
}

/** What to keep clear of when everything is shown: the tools at the left, and the map, either above or beside it. */
const CLEAR = [
  { left: 90, right: 60, top: 40, bottom: 200 },
  { left: 90, right: 250, top: 40, bottom: 60 },
];

export interface Layers {
  surface: HTMLElement;
  world: HTMLElement;
  dots: HTMLElement;
  /** What lies outside the sheet: left, right, above and below it. */
  beyond: HTMLElement[];
}

export class Camera {
  x = 80;
  y = 90;
  zoom = 1;
  sheet: Box = sheetFor([]);
  /** True once it has shown everything that was there when the board was first opened. */
  placed = false;
  #layers?: Layers;
  #followers = new Set<() => void>();
  #settling?: number;
  #frame = 0;
  #sharpAt = 0;

  attach(layers: Layers) {
    this.#layers = layers;
    this.#sharpAt = 0;
    this.#draw();
  }
  /** Calls `f` whenever the view changes. */
  follow(f: () => void) {
    this.#followers.add(f);
    return () => void this.#followers.delete(f);
  }
  #draw() {
    if (!this.#layers) return;
    const { x, y, zoom } = this;
    const { world, dots } = this.#layers;
    // Whole pixels keep words sharp, but would make zooming shake.
    const place = (at: number) => (zoom === this.#sharpAt ? Math.round(at * devicePixelRatio) / devicePixelRatio : at);
    world.style.transform = `translate(${place(x)}px, ${place(y)}px) scale(${zoom})`;
    let gap = DOTS * zoom;
    while (gap < NARROW) gap *= 2;
    while (gap > WIDE) gap /= 2;
    // The dots repeat, so moving them by less than one gap is enough.
    const phase = (at: number) => (((at + WIDE) % gap) + gap) % gap;
    dots.style.transform = `translate(${phase(x)}px, ${phase(y)}px)`;
    if (zoom !== this.#sharpAt) {
      dots.style.backgroundSize = `${gap}px ${gap}px`;
      clearTimeout(this.#settling);
      this.#settling = window.setTimeout(() => this.#sharpen(), 140);
    }
    this.#drawEdges();
    this.#followers.forEach((f) => f());
  }
  #drawEdges() {
    const { width, height } = this.#frameBox;
    const { sheet: s, zoom } = this;
    const [left, top] = [this.x + s.x * zoom, this.y + s.y * zoom];
    const [right, bottom] = [left + s.w * zoom, top + s.h * zoom];
    const at = [
      [left > 0, left - width, 0],
      [right < width, right, 0],
      [top > 0, 0, top - height],
      [bottom < height, 0, bottom],
    ] as const;
    this.#layers!.beyond.forEach((el, i) => {
      const [shown, dx, dy] = at[i]!;
      if (el.hidden === shown) el.hidden = !shown;
      if (shown) el.style.transform = `translate(${dx}px, ${dy}px)`;
    });
  }
  /** A layer that is only moved stays as sharp as when it was drawn. After zooming it is drawn once more, at its new size. */
  #sharpen() {
    const { world } = this.#layers!;
    this.#sharpAt = this.zoom;
    world.style.setProperty('--zoom', String(this.zoom));
    world.style.willChange = 'auto';
    requestAnimationFrame(() => world.style.removeProperty('will-change'));
  }
  get #frameBox() {
    return this.#layers!.surface.getBoundingClientRect();
  }
  /** As far out as the whole sheet fits. */
  #limit(zoom: number) {
    const { width, height } = this.#frameBox;
    const farthest = Math.min(1, (width - 2 * BEYOND) / this.sheet.w, (height - 2 * BEYOND) / this.sheet.h);
    return Math.min(CLOSEST, Math.max(farthest, zoom));
  }
  /** The nearest place from which you don't look too far past the edge. */
  #inside({ x, y, zoom }: View): View {
    const { width, height } = this.#frameBox;
    const { sheet: s } = this;
    const hold = (at: number, seen: number, start: number, size: number) => {
      const half = (seen / 2 - BEYOND) / zoom;
      return half * 2 > size ? start + size / 2 : Math.min(start + size - half, Math.max(start + half, at));
    };
    return { x: hold(x, width, s.x, s.w), y: hold(y, height, s.y, s.h), zoom };
  }
  /** Looks at a place, moved back onto the sheet if needed. */
  #look(view: View) {
    const { width, height } = this.#frameBox;
    const { x, y, zoom } = this.#inside(view);
    this.zoom = zoom;
    this.x = width / 2 - x * zoom;
    this.y = height / 2 - y * zoom;
    this.#draw();
  }
  toWorld(clientX: number, clientY: number): Spot {
    const { left, top } = this.#frameBox;
    return { x: (clientX - left - this.x) / this.zoom, y: (clientY - top - this.y) / this.zoom };
  }
  /** Where a place on the board is on the surface. */
  toSurface({ x, y }: Spot): Spot {
    return { x: x * this.zoom + this.x, y: y * this.zoom + this.y };
  }
  /** The middle of what you are looking at, and how close. It means the same on a screen of another size. */
  get view(): View {
    const { x, y, w, h } = this.seen;
    return { x: x + w / 2, y: y + h / 2, zoom: this.zoom };
  }
  /** Everything on screen, as a box on the board. */
  get seen(): Box {
    const { width, height } = this.#layers ? this.#frameBox : { width: 0, height: 0 };
    return { x: -this.x / this.zoom, y: -this.y / this.zoom, w: width / this.zoom, h: height / this.zoom };
  }
  /** Always true before the board has been on screen, because opening it shows everything anyway. */
  sees = (box: Box) => !this.#layers || overlaps(box, this.seen);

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
    const { x, y, zoom } = this.view;
    this.#look({ x: x - dx / zoom, y: y - dy / zoom, zoom });
  }
  /** Lets go of the board while it is moving, in pixels a millisecond. It slows down by itself. */
  throw(vx: number, vy: number) {
    this.stop();
    let last = performance.now();
    const step = (time: number) => {
      const passed = Math.min(40, Math.max(0, time - last));
      last = time;
      const kept = Math.exp(-passed / 260);
      const before = [this.x, this.y];
      this.#shift(vx * passed, vy * passed);
      const stuck = passed > 0 && before[0] === this.x && before[1] === this.y;
      [vx, vy] = [vx * kept, vy * kept];
      if (!stuck && Math.hypot(vx, vy) > 0.02) this.#frame = requestAnimationFrame(step);
    };
    if (Math.hypot(vx, vy) > 0.15) this.#frame = requestAnimationFrame(step);
  }
  /** Zooms while the spot under the pointer stays where it is. */
  zoomBy(factor: number, clientX: number, clientY: number) {
    this.stop();
    this.#zoomAt(this.zoom * factor, clientX, clientY);
  }
  #zoomAt(to: number, clientX: number, clientY: number) {
    const spot = this.toWorld(clientX, clientY);
    const { x, y } = this.view;
    const zoom = this.#limit(to);
    const closer = this.zoom / zoom;
    this.#look({ x: spot.x + (x - spot.x) * closer, y: spot.y + (y - spot.y) * closer, zoom });
  }
  /** The wheel of a mouse turns in steps. This makes one step a short, smooth movement. */
  glideBy(factor: number, clientX: number, clientY: number) {
    this.stop();
    const goal = this.#limit(this.zoom * factor);
    const step = () => {
      const left = Math.log(goal / this.zoom);
      const isThere = Math.abs(left) < 0.004;
      this.#zoomAt(isThere ? goal : this.zoom * Math.exp(left * 0.28), clientX, clientY);
      this.#frame = isThere ? 0 : requestAnimationFrame(step);
    };
    this.#frame = requestAnimationFrame(step);
  }
  /** Goes to a view, smoothly unless it is the first one. */
  goTo(view: View, smooth = this.placed) {
    this.stop();
    if (!this.#layers || !this.#frameBox.width) return;
    this.placed = true;
    const to = this.#inside({ ...view, zoom: this.#limit(view.zoom) });
    if (!smooth || matchMedia('(prefers-reduced-motion: reduce)').matches) return this.#look(to);
    const from = this.view;
    const start = performance.now();
    const step = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / GLIDE));
      const done = 1 - (1 - t) ** 3;
      const between = (a: number, b: number) => a + (b - a) * done;
      this.#look({ x: between(from.x, to.x), y: between(from.y, to.y), zoom: from.zoom * (to.zoom / from.zoom) ** done });
      this.#frame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    this.#frame = requestAnimationFrame(step);
  }
  zoomTo(zoom: number) {
    this.goTo({ ...this.view, zoom });
  }
  /** Shows all of these, never larger than `closest`. */
  fit(boxes: Box[], closest = 1) {
    if (!boxes.length || !this.#layers) return;
    const { width, height } = this.#frameBox;
    const all = around(boxes);
    const views = CLEAR.map(({ left, right, top, bottom }) => {
      const zoom = Math.min(closest, (width - left - right) / Math.max(1, all.w), (height - top - bottom) / Math.max(1, all.h));
      return { x: all.x + all.w / 2 + (right - left) / 2 / zoom, y: all.y + all.h / 2 + (bottom - top) / 2 / zoom, zoom };
    });
    this.goTo(views.reduce((a, b) => (b.zoom > a.zoom ? b : a)));
  }
}
