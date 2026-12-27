// The pet's own mind and body. It decides where to go, and moves its element there. Walking and jumping are animations that the
// browser runs by itself, so a pet on the move costs next to nothing.
import type { PetKind } from '../../../shared/model.ts';
import { ledges, ledgeUnder, placeOn, type Ledge } from './ledges.ts';
import { GROUND, HEIGHT, SPEED, WIDTH, type Move } from './moves.ts';

interface Spot {
  x: number;
  y: number;
}
/** What it feels like doing. */
export interface Nature {
  kind: PetKind;
  /** Too hungry to do much. */
  weak: boolean;
  sleepy: boolean;
}
const at = ({ x, y }: Spot) => `translate(${x - WIDTH / 2}px, ${y - HEIGHT + GROUND}px)`;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Walker {
  nature: Nature;
  readonly #el: HTMLElement;
  #spot: Spot;
  #moving?: Animation;
  /** Goes up whenever something new begins, so whatever went on before knows that it is over. */
  #turn = 0;
  #busy = false;

  constructor(el: HTMLElement, nature: Nature) {
    this.#el = el;
    this.nature = nature;
    const start = ledges().at(-1);
    this.#spot = start ? placeOn(start, start.to) : { x: innerWidth - WIDTH, y: innerHeight };
    this.#el.dataset.way = 'left';
    this.#place(this.#spot);
    this.live();
  }
  get spot() {
    return this.#spot;
  }
  leave() {
    this.#stop();
  }

  /* The body */
  pose(move: Move) {
    this.#el.dataset.move = move;
  }
  #place(spot: Spot) {
    this.#spot = spot;
    this.#el.style.transform = at(spot);
  }
  /** Ends what it was doing, right where it is. */
  #stop() {
    if (this.#moving) {
      const { e, f } = new DOMMatrix(getComputedStyle(this.#el).transform);
      this.#moving.cancel();
      this.#moving = undefined;
      this.#place({ x: e + WIDTH / 2, y: f + HEIGHT - GROUND });
    }
    return ++this.#turn;
  }
  /** Runs an animation to a place. False if something else came in between. */
  async #run(frames: Keyframe[], to: Spot, timing: KeyframeAnimationOptions) {
    const turn = this.#turn;
    this.#moving = this.#el.animate(frames, { ...timing, fill: 'forwards' });
    await this.#moving.finished.catch(() => {});
    if (turn !== this.#turn) return false;
    this.#place(to);
    this.#moving?.cancel();
    this.#moving = undefined;
    return true;
  }
  #face(x: number) {
    if (Math.abs(x - this.#spot.x) > 2) this.#el.dataset.way = x > this.#spot.x ? 'right' : 'left';
  }
  async #walk(x: number) {
    const to = { x, y: this.#spot.y };
    const far = Math.abs(x - this.#spot.x);
    if (far < 4) return true;
    this.#face(x);
    this.pose('walk');
    const speed = SPEED[this.nature.kind] * (this.nature.weak ? 0.6 : 1);
    this.#el.style.setProperty('--pace', this.nature.weak ? '1.66' : '1');
    return this.#run([{ transform: at(this.#spot) }, { transform: at(to) }], to, { duration: (far / speed) * 1000, easing: 'linear' });
  }
  /** Through the air, as anything flies that is only pulled down. */
  async #jump(to: Spot) {
    const from = this.#spot;
    this.#face(to.x);
    this.pose('stand');
    const turn = this.#turn;
    await wait(220);
    if (turn !== this.#turn) return false;
    this.pose('walk');
    const top = Math.max(0, from.y - to.y) + 26;
    const steps = 16;
    const frames = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      // Up to `top` above the start, and down to the end.
      const peak = 1 / (1 + Math.sqrt((top + to.y - from.y) / top));
      const y = from.y - top + top * ((t - peak) / peak) ** 2;
      return { transform: at({ x: from.x + (to.x - from.x) * t, y: t === 1 ? to.y : y }) };
    });
    const landed = await this.#run(frames, to, { duration: 380 + (top + Math.abs(to.x - from.x)) * 1.1, easing: 'linear' });
    if (landed) this.pose('stand');
    return landed;
  }

  /* The mind */
  /** Goes about its day until something happens. */
  live() {
    this.#busy = false;
    void this.#day(this.#stop());
  }
  async #day(turn: number) {
    const mine = () => turn === this.#turn;
    this.pose('stand');
    while (mine()) {
      if (!this.#isStanding()) return this.drop();
      if (isStill()) return this.pose('sit');
      const { sleepy, weak } = this.nature;
      const mood = Math.random();
      if (mood < (sleepy ? 0.7 : 0.1)) {
        this.pose('sleep');
        await wait(between(16_000, 40_000));
      } else if (mood < (weak ? 0.85 : 0.42)) {
        this.pose(Math.random() < 0.7 ? 'sit' : 'stand');
        await wait(between(3500, 9000));
      } else if (mood < 0.86) {
        const here = ledgeUnder(this.#spot.x, this.#spot.y);
        if (here && !(await this.#walk(between(here.from, here.to)))) return;
        if (mine()) this.pose('stand');
        await wait(between(600, 2400));
      } else if (!(await this.#wander())) return;
    }
  }
  /** Walks to the edge of where it is, and jumps to another place it can reach. */
  async #wander() {
    const all = ledges();
    const here = ledgeUnder(this.#spot.x, this.#spot.y, all);
    if (!here) return true;
    const gapTo = (l: Ledge) => Math.max(0, l.from - here.to, here.from - l.to);
    const near = all.filter((l) => l !== here && gapTo(l) < 330 && Math.abs(l.y - here.y) < 300);
    const there = near[Math.floor(Math.random() * near.length)];
    if (!there) return true;
    const middle = (there.from + there.to) / 2;
    const { x: edge } = placeOn(here, middle);
    return (await this.#walk(edge)) && this.#jump(placeOn(there, edge + Math.sign(middle - edge) * 60));
  }
  #isStanding() {
    const { x, y } = this.#spot;
    const under = ledgeUnder(x, y);
    return !under || (Math.abs(under.y - y) < 2 && x >= under.from - 1 && x <= under.to + 1);
  }
  /** Something moved under it, or went away. It falls if it has to. */
  settle() {
    if (!this.#busy && !this.#isStanding()) void this.drop();
  }

  /* What you do with it */
  /** Sits down and looks at you. */
  attend() {
    this.#stop();
    this.pose('sit');
  }
  pickUp() {
    this.#busy = true;
    this.#stop();
    this.pose('stand');
  }
  carry(dx: number, dy: number) {
    if (dx) this.#el.dataset.way = dx > 0 ? 'right' : 'left';
    this.#place({ x: this.#spot.x + dx, y: Math.min(innerHeight, this.#spot.y + dy) });
  }
  /** Lets go of it. It lands on whatever is below, and goes on with its day. */
  async drop() {
    this.#stop();
    this.#busy = true;
    const under = ledgeUnder(this.#spot.x, this.#spot.y);
    if (!under) return this.live();
    const to = placeOn(under, this.#spot.x);
    const fall = Math.max(0, to.y - this.#spot.y);
    const from = this.#spot;
    const steps = [0, 0.25, 0.5, 0.75, 1];
    const frames = steps.map((t) => ({ transform: at({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t * t }) }));
    const landed = await this.#run(frames, to, { duration: 120 + Math.sqrt(fall) * 22, easing: 'linear' });
    if (!landed) return;
    this.pose('stand');
    if (fall > 40) this.#squash();
    const turn = this.#turn;
    await wait(700);
    if (turn === this.#turn) this.live();
  }
  #squash() {
    this.#el.firstElementChild?.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(0.84)' }, { transform: 'scaleY(1)' }], {
      duration: 240,
      easing: 'ease-out',
    });
  }
  /** Goes to its food and eats. `onBite` is called for each bite, and `onDown` once its head is in the bowl. */
  async eat(food: Spot, bites: number, onBite: (left: number) => void) {
    this.#stop();
    this.#busy = true;
    const turn = this.#turn;
    const mine = () => turn === this.#turn;
    const side = food.x > this.#spot.x ? -1 : 1;
    // Its mouth is this far from its middle when its head is down.
    if (!(await this.#walk(food.x + side * WIDTH * 0.43))) return;
    this.#face(food.x);
    this.pose('eat');
    for (let i = 1; i <= bites; i++) {
      await wait(560);
      if (!mine()) return;
      onBite(1 - i / bites);
    }
    this.pose('sit');
    await wait(1800);
    if (mine()) this.live();
  }
  /** A place for food on the ledge it stands on. */
  foodPlace(): Spot {
    const here = ledgeUnder(this.#spot.x, this.#spot.y) ?? { from: 0, to: innerWidth, y: this.#spot.y };
    const way = this.#el.dataset.way === 'right' ? 1 : -1;
    const ahead = this.#spot.x + way * 110;
    const x = ahead > here.from - 40 && ahead < here.to + 40 ? ahead : this.#spot.x - way * 110;
    return { x: Math.max(here.from - 40, Math.min(here.to + 40, x)), y: here.y };
  }
}
