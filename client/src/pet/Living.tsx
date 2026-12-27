// A pet somewhere: its picture, what you can do with it, and its meals.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import type { Pet, Size } from '../../../shared/model.ts';
import { moodOf, type Mood } from '../../../shared/pet.ts';
import { useHour, useNow } from '../data/clock.ts';
import { bodyNow, giveMeal, type Dish } from '../data/pet.ts';
import { cx } from '../parts/basics.tsx';
import { PET_KINDS } from './kinds.ts';
import { PANEL, PetPanel, type PanelPlace } from './PetPanel.tsx';
import { Puppet } from './puppet.ts';
import { VIEW } from './view.ts';
import { Walker } from './walker.ts';
import { heightOf, type World } from './world.ts';

export const SAYS: Record<Mood, string> = { starving: 'Weak with hunger', hungry: 'Hungry', fine: 'Doing well', full: 'Full and happy' };
const shapeWord = (weight: number) =>
  weight < 22 ? 'very thin' : weight < 36 ? 'thin' : weight > 78 ? 'very round' : weight > 64 ? 'round' : '';
/** How it is doing, in a few words. */
export const saysOf = (pet: Pet) => {
  const body = bodyNow(pet);
  const shape = shapeWord(body.weight);
  return `${SAYS[moodOf(body)]}${shape && `, ${shape}`}`;
};
const BITES: Record<Size, number> = { 1: 4, 2: 7, 3: 11 };
const DRAG = 4;
/** How far a pointer has to stroke it for one heart. */
const STROKE = 90;
/** It notices a pointer this near, counted in its own widths. */
const NOTICES = 3;
const isLate = (hour: number) => hour >= 22 || hour < 6;

export interface Light {
  light: number;
  tint: readonly [number, number, number];
}
const DAYLIGHT: Light = { light: 1, tint: [1, 1, 1] };

interface Props {
  pet: Pet;
  world: World;
  light?: Light;
  indoors?: boolean;
  /** Only to look at. */
  quiet?: boolean;
  /** For whoever wants to call it. */
  mind?: RefObject<Walker | null>;
}
interface Meal {
  dish: Dish;
  x: number;
  y: number;
  left: number;
}

export function Living({ pet, world, light = DAYLIGHT, indoors = false, quiet, mind }: Props) {
  useNow(60_000);
  const { kind, name } = pet;
  const body = bodyNow(pet);
  const mood = moodOf(body);
  const sleepy = isLate(new Date(useHour()).getHours());
  const weak = mood === 'starving';

  const el = useRef<HTMLDivElement>(null);
  const walker = useRef<Walker>(null);
  const puppet = useRef<Puppet>(null);
  const [drawn, setDrawn] = useState(false);
  const [panel, setPanel] = useState<PanelPlace | null>(null);
  const [held, setHeld] = useState(false);
  const [meal, setMeal] = useState<Meal>();
  const { hearts, love } = useHearts();

  const nature = { kind, weak, sleepy, indoors };
  useLayoutEffect(() => {
    // A canvas can be given to a worker only once, so each life gets its own.
    const canvas = document.createElement('canvas');
    el.current!.querySelector('.pet-picture')!.append(canvas);
    const p = (puppet.current = new Puppet(canvas, kind, setDrawn));
    const w = (walker.current = new Walker(el.current!, p, world, nature));
    if (mind) mind.current = w;
    const stop = world.watch(() => w.settle());
    return () => {
      stop();
      w.leave();
      p.end();
      canvas.remove();
      setDrawn(false);
      if (mind) mind.current = null;
    };
    // Its nature is told below, whenever it changes.
  }, [kind, world, mind]);
  useEffect(() => {
    walker.current!.nature = { kind, weak, sleepy, indoors };
    // Hunger shows on its body.
    const fat = ((body.weight - 50) / 50) * (body.weight < 50 ? 0.045 : 0.075);
    puppet.current!.tell({ is: 'orders', orders: { fat, happy: mood === 'fine' || mood === 'full' } });
  }, [kind, weak, sleepy, indoors, body.weight, mood, world]);
  useEffect(() => puppet.current!.tell({ is: 'light', ...light }), [light, kind, world]);
  useGaze(el, puppet, world, !quiet);

  const close = () => {
    setPanel(null);
    walker.current!.live();
  };
  const greet = () => {
    if (panel) return close();
    walker.current!.attend();
    const { left, right, top, bottom } = el.current!.getBoundingClientRect();
    const half = PANEL / 2 + 12;
    const x = Math.max(half, Math.min(innerWidth - half, (left + right) / 2)) - PANEL / 2;
    // Above its head, or under its paws when it stands high up.
    setPanel(bottom > innerHeight / 2 ? { left: x, bottom: innerHeight - top + 4 } : { left: x, top: bottom + 4 });
    love();
  };
  /** The food drops down next to it, or into its bowl. The meal counts at once, so leaving early loses nothing. */
  const feed = async (dish: Dish) => {
    setPanel(null);
    const w = walker.current!;
    const place = w.foodPlace();
    setMeal({ dish, ...place, left: 1 });
    giveMeal(dish);
    await w.eat(place, BITES[dish.size], (left) => setMeal((m) => m && { ...m, left }));
    setMeal(undefined);
    [0, 160, 340].forEach((ms) => setTimeout(love, ms));
  };

  const from = useRef<{ x: number; y: number; far: number } | null>(null);
  const stroked = useRef(0);
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { x: e.clientX, y: e.clientY, far: 0 };
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const start = from.current;
    if (!start) {
      const box = el.current!.getBoundingClientRect();
      const [x, y] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
      puppet.current!.tell({ is: 'stroke', x, y, dx: e.movementX, dy: e.movementY });
      stroked.current += Math.hypot(e.movementX, e.movementY);
      if (stroked.current < STROKE) return;
      stroked.current = 0;
      return love();
    }
    const [dx, dy] = [e.clientX - start.x, e.clientY - start.y];
    start.far += Math.hypot(dx, dy);
    if (!held) {
      if (start.far < DRAG) return;
      setPanel(null);
      setHeld(true);
      walker.current!.pickUp();
    }
    walker.current!.carry(dx, dy);
    Object.assign(start, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = () => {
    if (!from.current) return;
    from.current = null;
    if (!held) return greet();
    setHeld(false);
    void walker.current!.drop();
  };

  const { food } = PET_KINDS[kind];
  return (
    <>
      {meal && (
        <span className="food" style={{ transform: `translate(${meal.x}px, ${meal.y}px)` }}>
          <i className={`meal z${meal.dish.size}`} style={{ scale: 0.35 + meal.left * 0.65, opacity: meal.left ? 1 : 0 }}>
            {food}
          </i>
        </span>
      )}
      <div ref={el} className={cx('pet', held && 'held', weak && 'weak')} style={{ width: world.width, height: heightOf(world) }}>
        <div className="pet-body">
          <i className="pet-shadow" />
          <div className="pet-picture">{!drawn && <img src={`pets/${kind}.webp`} alt="" />}</div>
        </div>
        {!quiet && (
          <button
            type="button"
            className="pet-touch"
            aria-label={`${name}, your ${kind}. ${SAYS[mood]}.`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && greet()}
          />
        )}
        {hearts.map(({ id, to }) => (
          <i key={id} className="heart" style={{ '--to': `${to}px` } as CSSProperties}>
            ♥
          </i>
        ))}
        {(mood === 'hungry' || weak) && !meal && !panel && <span className="wish glass">{food}</span>}
      </div>
      {panel && <PetPanel pet={pet} at={panel} onFeed={feed} onClose={close} />}
    </>
  );
}

let heartNo = 0;
function useHearts() {
  const [hearts, setHearts] = useState<{ id: number; to: number }[]>([]);
  const love = () => {
    const id = ++heartNo;
    setHearts((h) => [...h.slice(-6), { id, to: Math.random() * 56 - 28 }]);
    setTimeout(() => setHearts((h) => h.filter((x) => x.id !== id)), 1300);
  };
  return { hearts, love };
}

/** It looks at your pointer when that comes near. */
function useGaze(el: RefObject<HTMLElement | null>, puppet: RefObject<Puppet | null>, { width }: World, on: boolean) {
  useEffect(() => {
    if (!on) return;
    const OFTEN = 90;
    let last = 0;
    let looks = false;
    const look = (e: globalThis.PointerEvent) => {
      if (e.timeStamp - last < OFTEN) return;
      last = e.timeStamp;
      const box = el.current!.getBoundingClientRect();
      const unit = width / VIEW.wide;
      const x = (e.clientX - (box.left + box.right) / 2) / unit;
      const y = (box.top + box.height * 0.3 - e.clientY) / unit;
      const near = Math.hypot(x, y) < NOTICES * VIEW.wide;
      if (near || looks) puppet.current!.tell({ is: 'orders', orders: { look: near ? [x, y] : undefined } });
      looks = near;
    };
    addEventListener('pointermove', look, { passive: true });
    return () => removeEventListener('pointermove', look);
  }, [el, puppet, width, on]);
}
