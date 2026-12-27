// The pet's own mind. It decides where to go and moves its picture there, and tells the body what to do meanwhile. The browser runs
// the way from one place to the next by itself, so a pet on the move costs the page next to nothing.
import type { PetKind } from '../../../shared/model.ts';
import { VIEW } from './view.ts';
import type { Move } from './poses.ts';
import type { Puppet } from './puppet.ts';
import { groundOf, heightOf, ledgeUnder, placeOn, type Ledge, type Spot, type World } from './world.ts';

/** What it feels like doing. */
export interface Nature {
  kind: PetKind;
  /** Too hungry to do much. */
  weak: boolean;
  sleepy: boolean;
  /** It rather stays in its house: it rains, or it is late. */
  indoors: boolean;
}
/** How fast it goes, in its own units a second. */
const SPEED: Record<PetKind, number> = { cat: 0.82, dog: 0.86, fox: 0.86, rabbit: 1.1 };
const FALL = 2600;

const between = (a: number, b: number) => a + Math.random() * (b - a);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Walker {
  nature: Nature;
  readonly #el: HTMLElement;
  readonly #puppet: Puppet;
  readonly #world: World;
  #spot: Spot;
  #facing: 'left' | 'right' = 'left';
  #inside = false;
  #moving?: Animation;
  /** Goes up whenever something new begins, so whatever went on before knows that it is over. */
  #turn = 0;
  #busy = false;

  constructor(el: HTMLElement, puppet: Puppet, world: World, nature: Nature) {
    this.#el = el;
    this.#puppet = puppet;
    this.#world = world;
    this.nature = nature;
    const start = world.ledges().at(-1);
    this.#spot = start ? placeOn(start, between(start.from, start.to)) : { x: innerWidth / 2, y: world.floor() };
    if (world.door && nature.indoors) this.#enter(world.door().inside);
    this.#place(this.#spot);
    this.live();
  }
  get spot() {
    return this.#spot;
  }
  get facing() {
    return this.#facing;
  }
  leave() {
    this.#stop();
  }

  /* The body */
  #at({ x, y }: Spot, scale = 1) {
    const { width } = this.#world;
    return `translate(${x - width / 2}px, ${y - heightOf(this.#world) + groundOf(this.#world)}px) scale(${scale})`;
  }
  pose(move: Move, speed = 0) {
    this.#puppet.tell({ is: 'orders', orders: { move, speed, facing: this.#facing, held: false } });
  }
  #place(spot: Spot) {
    this.#spot = spot;
    this.#el.style.transform = this.#at(spot, this.#inside ? this.#world.door!().scale : 1);
  }
  #enter(spot: Spot) {
    this.#inside = true;
    this.#spot = spot;
    this.#el.dataset.inside = '';
  }
  #exit() {
    this.#inside = false;
    delete this.#el.dataset.inside;
  }
  /** Ends what it was doing, right where it is. */
  #stop() {
    if (this.#moving) {
      const { e, f } = new DOMMatrix(getComputedStyle(this.#el).transform);
      this.#moving.cancel();
      this.#moving = undefined;
      this.#place({ x: e + this.#world.width / 2, y: f + heightOf(this.#world) - groundOf(this.#world) });
    }
    return ++this.#turn;
  }
  /** Runs an animation to a place. False if something else came in between. */
  async #run(frames: string[], to: Spot, timing: KeyframeAnimationOptions) {
    const turn = this.#turn;
    this.#moving = this.#el.animate({ transform: frames }, { ...timing, fill: 'forwards' });
    await this.#moving.finished.catch(() => {});
    if (turn !== this.#turn) return false;
    this.#place(to);
    this.#moving?.cancel();
    this.#moving = undefined;
    return true;
  }
  #face(x: number) {
    if (Math.abs(x - this.#spot.x) > 2) this.#facing = x > this.#spot.x ? 'right' : 'left';
  }
  async #walk(x: number, haste = 1) {
    const to = { x, y: this.#spot.y };
    const far = Math.abs(x - this.#spot.x);
    if (far < 4) return true;
    this.#face(x);
    const speed = SPEED[this.nature.kind] * (this.nature.weak ? 0.6 : haste);
    this.pose('walk', speed);
    const pixels = (speed * this.#world.width) / VIEW.wide;
    return this.#run([this.#at(this.#spot), this.#at(to)], to, { duration: (far / pixels) * 1000, easing: 'linear' });
  }
  /** Through the air, as anything flies that is only pulled down. */
  async #jump(to: Spot) {
    const from = this.#spot;
    this.#face(to.x);
    this.pose('stand');
    const turn = this.#turn;
    await wait(260);
    if (turn !== this.#turn) return false;
    const way = to.x > from.x ? 1 : -1;
    this.pose('walk', 1.5);
    this.#puppet.tell({ is: 'push', x: way * 2, up: 3 });
    const top = Math.max(0, from.y - to.y) + 26;
    const steps = 16;
    const frames = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      // Up to `top` above the start, and down to the end.
      const peak = 1 / (1 + Math.sqrt((top + to.y - from.y) / top));
      const y = from.y - top + top * ((t - peak) / peak) ** 2;
      return this.#at({ x: from.x + (to.x - from.x) * t, y: t === 1 ? to.y : y });
    });
    const landed = await this.#run(frames, to, { duration: 380 + (top + Math.abs(to.x - from.x)) * 1.1, easing: 'linear' });
    if (landed) this.#land(1.6);
    return landed;
  }
  /** Everything loose on it goes on down for a moment, and settles. */
  #land(hard: number) {
    this.pose('stand');
    this.#puppet.tell({ is: 'push', x: 0, up: -hard * 2 });
    this.#el.firstElementChild?.animate(
      { transform: ['scaleY(1)', `scaleY(${1 - hard * 0.045})`, 'scaleY(1)'] },
      { duration: 260, easing: 'ease-out' },
    );
  }

  /* The mind */
  /** Goes about its day until something happens. */
  live() {
    this.#busy = false;
    void this.#day(this.#stop());
  }
  async #day(turn: number) {
    const mine = () => turn === this.#turn;
    if (!this.#inside) this.pose('stand');
    while (mine()) {
      if (this.#inside) {
        if (!this.nature.indoors) {
          await this.#comeOut();
          continue;
        }
        this.pose('sleep');
        await wait(4000);
        continue;
      }
      if (!this.#isStanding()) return this.drop();
      if (isStill()) return this.pose('sit');
      if (this.#world.door && this.nature.indoors) {
        if (!(await this.#goIn())) return;
        continue;
      }
      const { sleepy, weak } = this.nature;
      const mood = Math.random();
      if (mood < (sleepy ? 0.7 : 0.1)) {
        this.pose('sleep');
        await wait(between(16_000, 40_000));
      } else if (mood < (weak ? 0.85 : 0.42)) {
        this.pose(Math.random() < 0.7 ? 'sit' : 'stand');
        await wait(between(3500, 9000));
      } else if (mood < 0.86) {
        const here = ledgeUnder(this.#world, this.#spot);
        if (here && !(await this.#walk(between(here.from, here.to)))) return;
        if (mine()) this.pose('stand');
        await wait(between(600, 2400));
      } else if (!(await this.#wander())) return;
    }
  }
  /** Walks to the edge of where it is, and jumps to another place it can reach. */
  async #wander() {
    const all = this.#world.ledges();
    const here = ledgeUnder(this.#world, this.#spot, all);
    if (!here) return true;
    const gapTo = (l: Ledge) => Math.max(0, l.from - here.to, here.from - l.to);
    const near = all.filter((l) => l !== here && gapTo(l) < 330 && Math.abs(l.y - here.y) < 300);
    const there = near[Math.floor(Math.random() * near.length)];
    if (!there) return true;
    const middle = (there.from + there.to) / 2;
    const { x: edge } = placeOn(here, middle);
    return (await this.#walk(edge)) && this.#jump(placeOn(there, edge + Math.sign(middle - edge) * 60));
  }
  async #goIn() {
    const { outside, inside, scale } = this.#world.door!();
    if (!(await this.#walk(outside.x))) return false;
    this.pose('walk', SPEED[this.nature.kind] * 0.7);
    const went = await this.#run([this.#at(this.#spot), this.#at(inside, scale)], inside, { duration: 900, easing: 'ease-in-out' });
    if (!went) return false;
    this.#enter(inside);
    this.#place(inside);
    return true;
  }
  async #comeOut() {
    if (!this.#inside) return true;
    const { outside, inside, scale } = this.#world.door!();
    this.#exit();
    this.pose('walk', SPEED[this.nature.kind] * 0.7);
    const out = await this.#run([this.#at(inside, scale), this.#at(outside)], outside, { duration: 900, easing: 'ease-in-out' });
    if (out) this.pose('stand');
    return out;
  }
  #isStanding() {
    const { x, y } = this.#spot;
    const under = ledgeUnder(this.#world, this.#spot);
    return !under || (Math.abs(under.y - y) < 2 && x >= under.from - 1 && x <= under.to + 1);
  }
  /** Something moved under it, or went away. It falls if it has to. */
  settle() {
    if (this.#inside) this.#place(this.#world.door!().inside);
    else if (!this.#busy && !this.#isStanding()) void this.drop();
  }

  /* What you do with it */
  /** Sits down and looks at you. */
  attend() {
    this.#stop();
    this.pose(this.#inside ? 'sleep' : 'sit');
  }
  pickUp() {
    this.#busy = true;
    this.#stop();
    this.#exit();
    this.#puppet.tell({ is: 'orders', orders: { move: 'stand', speed: 0, held: true } });
  }
  carry(dx: number, dy: number) {
    if (Math.abs(dx) > 1) this.#facing = dx > 0 ? 'right' : 'left';
    this.#puppet.tell({ is: 'orders', orders: { facing: this.#facing } });
    this.#puppet.tell({ is: 'push', x: dx * 0.09, up: -dy * 0.09 });
    this.#place({ x: this.#spot.x + dx, y: Math.min(this.#world.floor(), this.#spot.y + dy) });
  }
  /** Lets go of it. It lands on whatever is below, and goes on with its day. */
  async drop() {
    this.#stop();
    this.#busy = true;
    const under = ledgeUnder(this.#world, this.#spot);
    if (!under) return this.live();
    const to = placeOn(under, this.#spot.x);
    const from = this.#spot;
    const fall = Math.max(0, to.y - from.y);
    const frames = [0, 0.25, 0.5, 0.75, 1].map((t) => this.#at({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t * t }));
    const landed = await this.#run(frames, to, { duration: 60 + Math.sqrt((2 * fall) / FALL) * 1000, easing: 'linear' });
    if (!landed) return;
    this.#land(Math.min(2.4, 0.4 + fall / 160));
    const turn = this.#turn;
    await wait(900);
    if (turn === this.#turn) this.live();
  }
  /** Runs to a place on the ground that you point at, and waits there for a moment. */
  async come(x: number) {
    this.#stop();
    this.#busy = true;
    if (!(await this.#comeOut())) return;
    const here = ledgeUnder(this.#world, this.#spot);
    if (!here || !(await this.#walk(placeOn(here, x).x, 1.7))) return;
    this.pose('sit');
    const turn = this.#turn;
    await wait(2600);
    if (turn === this.#turn) this.live();
  }
  /** Goes to its food and eats. `onBite` is called for each bite. */
  async eat(food: Spot, bites: number, onBite: (left: number) => void) {
    this.#stop();
    this.#busy = true;
    if (!(await this.#comeOut())) return;
    const turn = this.#turn;
    const mine = () => turn === this.#turn;
    // Its mouth is this far from its middle when its head is down. It goes to the side with the most room.
    const mouth = this.#world.width * 0.4;
    const here = ledgeUnder(this.#world, this.#spot);
    const side = food.x > this.#spot.x ? -1 : 1;
    const fits = (s: number) => !here || (food.x + s * mouth >= here.from - 1 && food.x + s * mouth <= here.to + 1);
    if (!(await this.#walk(food.x + (fits(side) ? side : -side) * mouth, 1.4))) return;
    this.#face(food.x);
    this.pose('eat');
    for (let i = 1; i <= bites; i++) {
      await wait(640);
      if (!mine()) return;
      onBite(1 - i / bites);
    }
    this.pose('sit');
    await wait(1800);
    if (mine()) this.live();
  }
  /** Its bowl, or a place for food on the ledge it stands on. */
  foodPlace(): Spot {
    if (this.#world.bowl) return this.#world.bowl();
    const here = ledgeUnder(this.#world, this.#spot) ?? { from: 0, to: innerWidth, y: this.#spot.y };
    const far = this.#world.width * 0.6;
    const way = this.#facing === 'right' ? 1 : -1;
    const ahead = this.#spot.x + way * far;
    const x = ahead > here.from - 40 && ahead < here.to + 40 ? ahead : this.#spot.x - way * far;
    return { x: Math.max(here.from - 40, Math.min(here.to + 40, x)), y: here.y };
  }
}
