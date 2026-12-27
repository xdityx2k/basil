// Paper toss: flick the paper into the bin. The fan is always on, so straight at the bin is only right when it barely blows.
import { BIN, PAPER, Room, type Point, type Wisp } from './room.ts';

const GRAVITY = 9.8;
const START: Point = { x: 0, y: 0.17, z: 0.55 };
/** How long a throw takes to come down to the height of the bin. */
const FLIGHT = 0.95;
const NEAREST = 2.3;
/** Each hit in a row moves the bin away a little. */
const FURTHER = 0.16;
const FURTHEST = 4.2;
/** The strongest wind, in metres a second gained each second. */
const STRONGEST = 2.4;
/** How far a flick goes, in pixels, before it counts. */
const FLICK = 22;
const REST = 0.75;
/** The fan stands this much further away than the bin. */
const BEHIND = 0.4;
/** How the wind rolls what lies on the floor, as a part of its own speed. */
const ROLL = 0.3;
const AIR: Wisp[] = Array.from({ length: 18 }, (_, i) => ({
  along: (i * 0.382) % 1,
  up: ((i * 0.618) % 1) * 1.3 - 0.6,
  near: ((i * 0.27) % 1) * 1.5 - 0.3,
  phase: i * 2.4,
}));

export interface TossEvents {
  onThrow: () => void;
  onLand: (hit: boolean) => void;
  onWind: (wind: number) => void;
}
interface Ball extends Point {
  vx: number;
  vy: number;
  vz: number;
  turn: number;
  spin: number;
  inside: boolean;
}
const fresh = (): Ball => ({ ...START, vx: 0, vy: 0, vz: 0, turn: Math.random() * 6, spin: 0, inside: false });

export class TossGame {
  private canvas: HTMLCanvasElement;
  private room: Room;
  private events: TossEvents;
  private ball = fresh();
  private state: 'ready' | 'flying' | 'resting' = 'ready';
  private hit = false;
  private rested = 0;
  /** The last few that missed stay on the floor. */
  private old: Ball[] = [];
  private streak = 0;
  private far = NEAREST;
  private wind = 0;
  private fan = 0;
  private grown = 1;
  private press: { x: number; y: number } | null = null;
  private aim: number | null = null;
  private near = false;
  private frame = 0;
  private last = 0;
  private stopListening = new AbortController();

  constructor(canvas: HTMLCanvasElement, events: TossEvents) {
    this.canvas = canvas;
    this.events = events;
    this.room = new Room(canvas);
    this.blow();
    const { signal } = this.stopListening;
    canvas.addEventListener('pointerenter', () => this.wake(true), { signal });
    canvas.addEventListener('pointerleave', () => (this.near = false), { signal });
    canvas.addEventListener('pointerdown', this.onDown, { signal });
    canvas.addEventListener('pointermove', this.onMove, { signal });
    canvas.addEventListener('pointerup', this.onUp, { signal });
    canvas.addEventListener('pointercancel', this.onCancel, { signal });
  }
  look(dark: boolean) {
    this.room.dark = dark;
    this.resize();
  }
  resize() {
    this.room.resize();
    this.room.furnish().then(
      () => this.room.width && this.draw(),
      // Without its pictures there is no game, but the page goes on.
      () => {},
    );
  }
  free() {
    this.stopListening.abort();
    cancelAnimationFrame(this.frame);
  }

  private blow() {
    const strength = Math.min(STRONGEST, 0.5 + this.streak * 0.25 + Math.random() * 1.3);
    this.wind = (Math.random() < 0.5 ? -1 : 1) * strength;
    this.events.onWind(this.wind);
  }
  /* Throwing */
  private onDown = (e: PointerEvent) => {
    if (this.state !== 'ready') return;
    this.canvas.setPointerCapture(e.pointerId);
    this.press = { x: e.clientX, y: e.clientY };
    this.wake(true);
  };
  private aimOf(e: PointerEvent) {
    if (!this.press) return null;
    const [dx, up] = [e.clientX - this.press.x, this.press.y - e.clientY];
    return up < FLICK ? null : Math.max(-0.9, Math.min(0.9, dx / up));
  }
  private onMove = (e: PointerEvent) => {
    this.aim = this.aimOf(e);
  };
  private onUp = (e: PointerEvent) => {
    const aim = this.aimOf(e);
    this.onCancel();
    if (aim !== null) this.throwAt(aim);
  };
  private onCancel = () => {
    this.press = this.aim = null;
  };
  /** `aim` is how far sideways for each step forward. The strength is always right: the skill is in the wind. */
  throwAt(aim: number) {
    if (this.state !== 'ready') return;
    Object.assign(this.ball, this.speed(aim), { spin: 7 + Math.random() * 5 });
    this.state = 'flying';
    this.events.onThrow();
    this.wake(this.near);
  }
  private speed(aim: number) {
    const way = this.far - START.z;
    return {
      vx: (aim * way) / FLIGHT,
      vy: (BIN.height - START.y + 0.5 * GRAVITY * FLIGHT ** 2) / FLIGHT,
      vz: way / FLIGHT,
    };
  }

  /* Moving */
  private wake(near: boolean) {
    this.near = near;
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.step);
  }
  private step = (time: number) => {
    const passed = Math.min(0.05, (time - this.last) / 1000);
    this.last = time;
    // Small steps, so a fast ball can't jump past the rim.
    for (let left = passed; left > 0; left -= 0.008) this.move(Math.min(left, 0.008));
    this.fan += passed * (5 + Math.abs(this.wind) * 9);
    for (const w of AIR) {
      w.along = (w.along + passed * (0.2 + Math.abs(this.wind) * 0.26)) % 1;
      w.phase += passed * 1.6;
    }
    this.sweep(passed);
    this.grown = Math.min(1, this.grown + passed * 5);
    this.draw();
    // Nothing moves while nobody plays.
    const playing = this.near || this.press || this.state !== 'ready' || this.grown < 1;
    this.frame = playing && this.canvas.isConnected ? requestAnimationFrame(this.step) : 0;
  };
  private move(t: number) {
    const b = this.ball;
    if (this.state === 'ready') return;
    if (this.state === 'resting') {
      this.rested += t;
      if (this.rested > REST) this.next();
    }
    if (!b.inside && b.y > PAPER * 1.2) b.vx += this.wind * t;
    b.vy -= GRAVITY * t;
    const before = b.y;
    b.x += b.vx * t;
    b.y += b.vy * t;
    b.z += b.vz * t;
    b.turn += b.spin * t;
    if (b.inside) this.settle(b);
    else {
      this.meetBin(b, before);
      if (b.y < PAPER) this.bounce(b);
    }
  }
  private meetBin(b: Ball, before: number) {
    const [dx, dz] = [b.x, b.z - this.far];
    const off = Math.hypot(dx, dz);
    const crossing = before >= BIN.height && b.y < BIN.height && b.vy < 0;
    if (crossing && off < BIN.top - PAPER * 0.35) {
      b.inside = true;
      this.land(true);
    } else if (crossing && off < BIN.top + PAPER) {
      // On the rim it hops off, away from the middle.
      b.y = BIN.height;
      b.vy = Math.abs(b.vy) * 0.42;
      b.vx = (dx / off) * 1.1 + b.vx * 0.3;
      b.vz = (dz / off) * 0.8 + b.vz * 0.2;
    } else if (b.y < BIN.height && off < BIN.bottom + PAPER + 0.06) {
      // Against the side.
      b.vx = (dx / off) * 1.2;
      b.vz = (dz / off) * 1.2;
    }
  }
  private settle(b: Ball) {
    const room = BIN.bottom - PAPER * 0.5;
    const [dx, dz] = [b.x, b.z - this.far];
    const off = Math.hypot(dx, dz);
    if (off > room) {
      b.x = (dx / off) * room;
      b.z = this.far + (dz / off) * room;
      b.vx *= -0.35;
      b.vz *= -0.35;
    }
    if (b.y < PAPER * 1.3) {
      b.y = PAPER * 1.3;
      b.vy *= -0.3;
      b.spin *= 0.5;
    }
  }
  /** The wind slowly rolls the old paper away, until it is out of the room or up against the bin. */
  private sweep(t: number) {
    for (const p of this.old) {
      const to = p.x + this.wind * ROLL * t;
      if (Math.hypot(to, p.z - this.far) < BIN.bottom + PAPER) continue;
      p.turn += (Math.abs(to - p.x) / PAPER) * 2;
      p.x = to;
    }
  }
  private bounce(b: Ball) {
    b.y = PAPER;
    b.vy = b.vy < -0.6 ? -b.vy * 0.42 : 0;
    b.vx *= 0.6;
    b.vz *= 0.6;
    b.spin *= 0.6;
    if (this.state === 'flying') this.land(false);
  }
  private land(hit: boolean) {
    this.state = 'resting';
    this.rested = 0;
    this.hit = hit;
    this.events.onLand(hit);
  }
  private next() {
    if (!this.hit) this.old = [...this.old, this.ball].slice(-4);
    this.streak = this.hit ? this.streak + 1 : 0;
    this.far = Math.min(FURTHEST, NEAREST + this.streak * FURTHER);
    this.ball = fresh();
    this.state = 'ready';
    this.grown = 0;
    this.blow();
  }

  /* Drawing */
  private draw() {
    const { room, ball: b, far } = this;
    room.clear();
    room.sign(this.wind, far);
    room.fan(this.wind, this.fan, far + BEHIND);
    const shadowOf = (p: Ball) => p.inside || room.shadow(p.x, p.z, PAPER * (1.5 + p.y * 0.6), Math.max(0.05, 0.34 - p.y * 0.18));
    for (const p of this.old) {
      shadowOf(p);
      room.ball(p, p.turn);
    }
    shadowOf(b);
    const behind = !b.inside && b.z > far;
    if (behind) room.ball(b, b.turn);
    room.binBack(far);
    if (b.inside) room.ball(b, b.turn);
    room.binFront(far);
    for (const w of AIR) room.air(w, this.wind, far + BEHIND);
    if (this.aim !== null) {
      const v = this.speed(this.aim);
      const at = (i: number) => (i + 1) * 0.075;
      room.dots(
        Array.from({ length: 9 }, (_, i) => ({
          x: v.vx * at(i),
          y: START.y + v.vy * at(i) - 0.5 * GRAVITY * at(i) ** 2,
          z: START.z + v.vz * at(i),
        })),
      );
    }
    if (!b.inside && !behind) room.ball(b, b.turn, this.grown);
  }
}
