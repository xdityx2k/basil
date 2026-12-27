// Runs one pet: takes orders, moves its body and draws it. It works in a worker, so the page has nothing to do for it, and on the page
// itself where a browser can't do that.
import type { PetKind } from '../../../shared/model.ts';
import { Body, type Model, type Orders } from './body.ts';
import { Painter, type Hand } from './paint.ts';
import { VIEW } from './view.ts';

export type Said =
  | { is: 'orders'; orders: Partial<Orders> }
  /** A hand at a place in the picture, from 0 to 1, that moved this far, in pixels. */
  | { is: 'stroke'; x: number; y: number; dx: number; dy: number }
  | { is: 'push'; x: number; up: number }
  | { is: 'light'; light: number; tint: readonly [number, number, number] }
  | { is: 'size'; width: number; height: number }
  | { is: 'pause'; paused: boolean };
export interface Start {
  is: 'start';
  canvas: OffscreenCanvas | HTMLCanvasElement;
  kind: PetKind;
  /** Where the model is, as a whole address. */
  url: string;
}

const ASLEEP = 1000 / 12;
const CALM = 1000 / 24;
const QUICK = 1000 / 70;
const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export class Live {
  readonly #canvas: Start['canvas'];
  readonly #waiting: Said[] = [];
  #body?: Body;
  #painter?: Painter;
  #hands: Hand[] = [];
  #light = 1;
  #tint: readonly [number, number, number] = [1, 1, 1];
  #frame = 0;
  #drawn = 0;
  #paused = false;
  #ended = false;

  constructor({ canvas, kind, url }: Start, onReady: (works: boolean) => void) {
    this.#canvas = canvas;
    void this.#start(kind, url).then(
      () => onReady(true),
      () => onReady(false),
    );
  }
  async #start(kind: PetKind, url: string) {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`No model of a ${kind}`);
    const { points, corners, ...model } = (await answer.json()) as Omit<Model, 'kind'> & { points: string; corners: string };
    if (this.#ended) return;
    const whole: Model = { ...model, kind };
    this.#painter = new Painter(this.#canvas, whole, bytes(points), bytes(corners));
    this.#body = new Body(whole);
    this.#waiting.splice(0).forEach((s) => this.hear(s));
    this.#next();
  }
  end() {
    this.#ended = true;
    cancelAnimationFrame(this.#frame);
  }

  hear(s: Said) {
    const body = this.#body;
    if (!body) return void this.#waiting.push(s);
    if (s.is === 'orders') body.orders = { ...body.orders, ...s.orders };
    else if (s.is === 'push') body.push(s.x, s.up);
    else if (s.is === 'light') [this.#light, this.#tint] = [s.light, s.tint];
    else if (s.is === 'size') Object.assign(this.#canvas, { width: s.width, height: s.height });
    else if (s.is === 'stroke') this.#stroke(s);
    else {
      this.#paused = s.paused;
      cancelAnimationFrame(this.#frame);
      if (!s.paused) this.#next();
    }
  }
  #stroke({ x, y, dx, dy }: Said & { is: 'stroke' }) {
    const far = Math.hypot(dx, dy) || 1;
    const hand = {
      x: VIEW.middle + (x - 0.5) * VIEW.wide,
      y: (1 - y) * VIEW.high - VIEW.ground,
      dx: dx / far,
      dy: -dy / far,
      left: Math.min(1, 0.35 + far / 12),
    };
    const last = this.#hands.at(-1);
    // A hand that goes on is the same hand. Further away it leaves the last place to settle by itself.
    if (last && Math.hypot(last.x - hand.x, last.y - hand.y) < 0.14) Object.assign(last, hand, { left: Math.max(hand.left, last.left) });
    else this.#hands = [...this.#hands.slice(-4), hand];
  }

  #next() {
    if (!this.#paused && !this.#ended) this.#frame = requestAnimationFrame((now) => this.#tick(now));
  }
  #tick(now: number) {
    this.#next();
    const body = this.#body!;
    // Breathing doesn't need sixty pictures a second.
    const calm = body.orders.move !== 'walk' && !body.orders.held && !this.#hands.length && !body.isSettling;
    const past = now - this.#drawn;
    if (past < (!calm ? QUICK : body.orders.move === 'sleep' ? ASLEEP : CALM)) return;
    this.#drawn = now;
    // After a pause it goes on from where it was. Springs are followed in steps small enough to be exact.
    const time = Math.min(past, 60) / 1000;
    const steps = Math.ceil(time / 0.012);
    for (let i = 0; i < steps; i++) body.step(time / steps);
    for (const h of this.#hands) h.left *= Math.exp(-time * 2.6);
    this.#hands = this.#hands.filter((h) => h.left > 0.03);
    this.#painter!.draw(body, this.#hands, this.#light, this.#tint);
  }
}
