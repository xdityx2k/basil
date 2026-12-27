// The pet's body: it goes from one pose to the next, and everything loose on it follows a moment later. Ears, tail and coat are
// springs. They are pulled along by the bones they hang on, swing past them, and settle.
import { BONES, flat, LASTS, NUMBERS, poseAt, stepOf, type Animal, type Move } from './poses.ts';

export interface Model extends Animal {
  vertices: number;
  fur: number;
  triangles: number;
  pupil: [number, number];
  /** The colour of its eyelids. */
  lid: [number, number, number];
  droops: boolean;
  bones: Record<string, [from: V3, to: V3]>;
}
type V3 = [number, number, number];
/** What the page tells the body. Everything that is a place or a speed is in the animal's own units, with x to the right and y up. */
export interface Orders {
  move: Move;
  facing: 'left' | 'right';
  /** How fast it travels over the screen. */
  speed: number;
  /** 1 is as brisk as it gets. */
  pace: number;
  /** Below 0 it is thin, above 0 it is round. */
  fat: number;
  happy: boolean;
  /** What it looks at, seen from its head. */
  look?: [x: number, y: number];
  held: boolean;
}

/** How far it turns towards you when it goes to the side, so both of its eyes show. */
const TURN = 0.62;
const { sin, cos, atan2, PI, exp, min, max, abs, hypot } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const BLEND = 0.38;

/** A 3 by 4 matrix, row by row. */
type M = Float32Array;
const row = (m: M, r: number, x: number, y: number, z: number) => m[r]! * x + m[r + 1]! * y + m[r + 2]! * z + m[r + 3]!;
function times(a: M, b: M, out = new Float32Array(12)) {
  for (let r = 0; r < 12; r += 4)
    for (let c = 0; c < 4; c++) out[r + c] = a[r]! * b[c]! + a[r + 1]! * b[4 + c]! + a[r + 2]! * b[8 + c]! + (c === 3 ? a[r + 3]! : 0);
  return out;
}
/** Turns around a point: first by `nod` around the axis across the body, then by `yaw` around the upright one, then by `roll`. */
function turnAt([x, y, z]: V3, yaw: number, nod = 0, roll = 0): M {
  const [cy, sy, cn, sn, cr, sr] = [cos(yaw), sin(yaw), cos(nod), sin(nod), cos(roll), sin(roll)];
  const a = [cy * cn, -sy * cr + cy * sn * sr, -sy * sr - cy * sn * cr];
  const b = [sy * cn, cy * cr + sy * sn * sr, cy * sr - sy * sn * cr];
  const c = [sn, -cn * sr, cn * cr];
  return new Float32Array([a, b, c].flatMap((v, i) => [...v, [x, y, z][i]! - v[0]! * x - v[1]! * y - v[2]! * z]));
}

/** A value that is pulled towards a target, swings past it and comes to rest. */
class Spring {
  at = 0;
  speed = 0;
  readonly #stiff: number;
  readonly #calm: number;
  constructor(stiff: number, calm: number) {
    this.#stiff = stiff;
    this.#calm = calm;
  }
  step(to: number, dt: number) {
    this.speed += ((to - this.at) * this.#stiff - this.speed * this.#calm) * dt;
    this.at += this.speed * dt;
    return this.at;
  }
  get moves() {
    return abs(this.speed) > 0.004;
  }
}

const COUNT = BONES.length + 2;
const EAR = BONES.length;

export class Body {
  readonly model: Model;
  /** For the skin: where each bone took its part of it, and which way each part of the coat is blown. */
  readonly bones = new Float32Array(COUNT * 12);
  readonly flow = new Float32Array(COUNT * 3);
  turn = -TURN;
  lid = 0;
  /** How far its tongue is out, from 0 to 1. */
  tongue = 0;
  breath = 0;
  fat = 0;
  orders: Orders = { move: 'stand', facing: 'left', speed: 0, pace: 1, fat: 0, happy: true, held: false };

  #time = 0;
  #phase = 0;
  #move: Move = 'stand';
  #blend = 1;
  readonly #now = new Float32Array(NUMBERS);
  readonly #before = new Float32Array(NUMBERS);
  readonly #ends: [from: V3, to: V3][];
  readonly #middles = new Float32Array(COUNT * 3);
  readonly #coat = Array.from({ length: COUNT * 3 }, () => new Spring(150, 11));
  readonly #tail = Array.from({ length: 4 }, () => new Spring(120, 9));
  readonly #ears = Array.from({ length: 4 }, (_, i) => new Spring(i < 2 ? 210 : 260, 10));
  readonly #yaw = new Spring(60, 13);
  readonly #gaze = [new Spring(46, 11), new Spring(46, 11)] as const;
  #blinkAt = 2;
  #first = true;

  constructor(model: Model) {
    this.model = model;
    this.#ends = Object.values(model.bones);
    this.#yaw.at = this.#aim();
    flat(poseAt(model, 'stand', 0), this.#now);
  }

  #aim() {
    return this.orders.facing === 'right' ? -TURN : TURN - PI;
  }
  /** Something still swings, so it can't be left alone yet. */
  get isSettling() {
    return this.#blend < 1 || this.#yaw.moves || this.#coat.some((s) => s.moves) || this.#ears.some((s) => s.moves);
  }

  step(dt: number) {
    const { orders } = this;
    this.#time += dt;
    this.#pose(dt);
    const turn = (this.turn = this.#yaw.step(this.#aim(), dt));
    this.fat += (orders.fat - this.fat) * (1 - exp(-dt * 3));
    this.breath = sin((this.#time * 2 * PI) / (this.#move === 'sleep' ? 3.6 : 2.4));
    this.#blink();
    const pants = orders.happy && (this.#move === 'walk' || this.#move === 'sit' || this.#move === 'stand');
    this.tongue += ((pants ? 0.86 + 0.14 * sin(this.#time * 13) : 0) - this.tongue) * (1 - exp(-dt * 9));

    const p = this.#now;
    const mats: M[] = [];
    BONES.forEach(([a, b], i) => {
      const [[x0, y0, z0], [x1, , z1]] = this.#ends[i]!;
      const [ax, az, bx, bz] = [p[a * 2]!, p[a * 2 + 1]!, p[b * 2]!, p[b * 2 + 1]!];
      const nod = atan2(bz - az, bx - ax) - atan2(z1 - z0, x1 - x0);
      const m = turnAt([x0, y0, z0], 0, nod);
      m[3]! += ax - x0;
      m[11]! += az - z0;
      mats.push(m);
    });
    this.#lookAround(mats, dt);
    this.#wag(mats, dt);
    this.#hang(mats, dt);
    mats.forEach((m, i) => this.bones.set(m, i * 12));
    this.#blow(mats, dt, turn);
    this.#first = false;
  }

  #pose(dt: number) {
    const { model, orders } = this;
    if (orders.move !== this.#move) {
      this.#before.set(this.#now);
      this.#blend = 0;
      this.#move = orders.move;
      this.#phase = 0;
    }
    const quick = this.#move === 'walk' ? max(0.3, orders.speed / stepOf(model)) : 1000 / LASTS[this.#move];
    this.#phase = (this.#phase + dt * quick) % 1;
    flat(poseAt(model, this.#move, this.#phase), this.#now);
    if (this.#blend < 1) {
      this.#blend = min(1, this.#blend + dt / BLEND);
      const k = this.#blend ** 2 * (3 - 2 * this.#blend);
      for (let i = 0; i < NUMBERS; i++) this.#now[i] = this.#before[i]! * (1 - k) + this.#now[i]! * k;
    }
  }

  #blink() {
    const asleep = this.#move === 'sleep' && this.#blend > 0.6;
    const t = this.#time - this.#blinkAt;
    if (t > 0.18) this.#blinkAt = this.#time + 1.4 + Math.random() * 4;
    const blinking = t > 0 && t < 0.18 ? sin((t / 0.18) * PI) : 0;
    this.lid += ((asleep ? 1 : max(blinking, 0)) - this.lid) * (asleep ? 0.12 : 1);
  }

  /** The head turns to what it looks at, the neck helps a little. */
  #lookAround(mats: M[], dt: number) {
    const { look, held } = this.orders;
    let [side, up] = [0, 0];
    if (look && !held && (this.#move === 'sit' || this.#move === 'stand')) {
      const [x, y] = look;
      // It looks at a place some way in front of the glass, where you are.
      const DEPTH = 2.2;
      let yaw = atan2(-DEPTH, x) - this.turn;
      yaw = atan2(sin(yaw), cos(yaw));
      side = clamp(yaw, -1.15, 1.15);
      up = clamp(atan2(y, hypot(x, DEPTH)), -0.55, 0.5);
    } else if (this.#move === 'stand' || this.#move === 'sit') side = 0.35 * sin(this.#time * 0.5) * sin(this.#time * 0.23);
    const [yaw, nod] = [this.#gaze[0].step(side, dt), this.#gaze[1].step(up, dt)];
    const at = (n: number): V3 => [this.#now[n * 2]!, 0, this.#now[n * 2 + 1]!];
    const neck = turnAt(at(2), yaw * 0.4, nod * 0.3);
    const head = times(neck, turnAt(at(3), yaw * 0.6, nod * 0.7));
    mats[2] = times(neck, mats[2]!);
    mats[3] = times(head, mats[3]!);
  }

  /** Each part of the tail follows the one before it. */
  #wag(mats: M[], dt: number) {
    const { happy, held } = this.orders;
    const { kind } = this.model;
    const asleep = this.#move === 'sleep';
    const wags = kind === 'dog' && happy && !asleep;
    let to = wags ? 0.42 * sin(this.#time * (held ? 7 : 11)) : asleep ? 0 : 0.16 * sin(this.#time * 1.7);
    let whole: M | undefined;
    for (let i = 0; i < 4; i++) {
      const bend = this.#tail[i]!.step(to, dt);
      const from = i ? 5 + i - 1 : 0;
      const at: V3 = [this.#now[from * 2]!, 0, this.#now[from * 2 + 1]!];
      const own = turnAt(at, bend * (i ? 0.75 : 0.9));
      whole = whole ? times(whole, own) : own;
      mats[4 + i] = times(whole, mats[4 + i]!);
      to = bend;
    }
  }

  /** Ears that hang are pendulums. Ears that stand give way a little, and twitch now and then. */
  #hang(mats: M[], dt: number) {
    const head = mats[3]!;
    const { droops } = this.model;
    // How far the head is nodded, and how fast its top moves: both swing an ear.
    const nod = atan2(head[8]!, head[0]!);
    const [vx, vy, vz] = this.#coat.slice(9, 12).map((s) => s.at) as V3;
    const loose = droops ? 0.7 : 0.3;
    const twitch = droops ? 0 : 0.35 * max(0, sin(this.#time * 0.9)) ** 60;
    const [aside, along] = [clamp(vy * loose, -0.9, 0.9), clamp(vx * loose, -0.9, 0.9)];
    for (const i of [0, 1]) {
      const out = i ? -1 : 1;
      const back = this.#ears[i]!.step((droops ? -nod * 0.85 : 0) - along + (this.#move === 'eat' ? 0 : twitch * (i ? 1 : 0.2)), dt);
      const wide = this.#ears[i + 2]!.step(aside + (droops ? clamp(vz * 0.8, 0, 0.7) * out : 0), dt);
      const [root] = this.#ends[EAR + i]!;
      mats[EAR + i] = times(head, turnAt(root, 0, back, droops ? max(wide * out, -0.06) * out : wide));
    }
  }

  /** The coat streams behind whatever carries it. */
  #blow(mats: M[], dt: number, turn: number) {
    const { speed, facing } = this.orders;
    const going = speed * (facing === 'right' ? 1 : -1);
    const [cx, cy] = [cos(turn) * going, -sin(turn) * going];
    for (let i = 0; i < COUNT; i++) {
      const [a, b] = this.#ends[i]!;
      const at: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      for (let k = 0; k < 3; k++) {
        const n = i * 3 + k;
        const now = row(mats[i]!, k * 4, ...at);
        // Its speed through the air, in the body's own directions.
        const own = this.#first ? 0 : (now - this.#middles[n]!) / dt;
        const v = clamp(own, -4, 4) + (k === 0 ? cx : k === 1 ? cy : 0) + this.#pushed[k]!;
        this.#middles[n] = now;
        this.flow[n] = this.#coat[n]!.step(clamp(-v * 0.32, -1.1, 1.1), dt);
      }
    }
    for (let k = 0; k < 3; k++) this.#pushed[k]! *= exp(-dt * 9);
  }
  readonly #pushed: V3 = [0, 0, 0];
  /** It was moved by something else: carried, dropped or landed. */
  push(x: number, up: number) {
    this.#pushed[0] = clamp(this.#pushed[0] + cos(this.turn) * x, -5, 5);
    this.#pushed[1] = clamp(this.#pushed[1] - sin(this.turn) * x, -5, 5);
    this.#pushed[2] = clamp(this.#pushed[2] + up, -5, 5);
  }
}
