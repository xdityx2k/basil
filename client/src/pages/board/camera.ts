// What part of a board you are looking at. It moves the page directly, without redrawing anything in React,
// so panning and zooming stay smooth however much is on the board.
const MIN = 0.1;
const MAX = 4;
const DOTS = 26;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Spot {
  x: number;
  y: number;
}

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
    const gap = DOTS * zoom * (zoom < 0.5 ? 4 : 1);
    this.#surface.style.backgroundSize = `${gap}px ${gap}px`;
    this.#surface.style.backgroundPosition = `${x}px ${y}px`;
    clearTimeout(this.#settling);
    this.#settling = window.setTimeout(() => this.#world!.style.removeProperty('will-change'), 160);
    this.#followers.forEach((f) => f());
  }
  get #view() {
    return this.#surface!.getBoundingClientRect();
  }
  toWorld(clientX: number, clientY: number): Spot {
    const { left, top } = this.#view;
    return { x: (clientX - left - this.x) / this.zoom, y: (clientY - top - this.y) / this.zoom };
  }
  /** The middle of what you are looking at. */
  get middle() {
    const { left, top, width, height } = this.#view;
    return this.toWorld(left + width / 2, top + height / 2);
  }
  /** Always true before the board has been on screen, because opening it shows everything anyway. */
  sees({ x, y, w, h }: Box) {
    if (!this.#surface) return true;
    const { left, top, right, bottom } = this.#view;
    const [a, b] = [this.toWorld(left, top), this.toWorld(right, bottom)];
    return x + w / 2 > a.x && x + w / 2 < b.x && y + h / 2 > a.y && y + h / 2 < b.y;
  }
  pan(dx: number, dy: number) {
    this.x += dx;
    this.y += dy;
    this.#draw();
  }
  /** Zooms while the spot under the pointer stays where it is. Without one, around the middle. */
  zoomBy(factor: number, clientX?: number, clientY?: number) {
    const { left, top, width, height } = this.#view;
    const [px, py] = [(clientX ?? left + width / 2) - left, (clientY ?? top + height / 2) - top];
    const zoom = Math.min(MAX, Math.max(MIN, this.zoom * factor));
    this.x = px - ((px - this.x) * zoom) / this.zoom;
    this.y = py - ((py - this.y) * zoom) / this.zoom;
    this.zoom = zoom;
    this.#draw();
  }
  /** Shows all of these, never larger than life. The bottom keeps room for the tools. */
  fit(boxes: Box[]) {
    if (!boxes.length) return;
    const { width, height } = this.#view;
    const left = Math.min(...boxes.map((b) => b.x));
    const top = Math.min(...boxes.map((b) => b.y));
    const w = Math.max(...boxes.map((b) => b.x + b.w)) - left;
    const h = Math.max(...boxes.map((b) => b.y + b.h)) - top;
    const room = { w: width - 120, h: height - 170 };
    this.zoom = Math.max(MIN, Math.min(1, room.w / w, room.h / h));
    this.x = (width - w * this.zoom) / 2 - left * this.zoom;
    this.y = (height - 60 - h * this.zoom) / 2 - top * this.zoom;
    this.placed = true;
    this.#draw();
  }
}
