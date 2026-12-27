// Your pet. It lives wherever there is something to stand on, over whatever you are doing, and eats the work you finish.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { Pet as PetDoc, Size } from '../../../shared/model.ts';
import { moodOf, type Mood } from '../../../shared/pet.ts';
import { useHour, useNow } from '../data/clock.ts';
import { bodyNow, giveMeal, hidePet, usePet, usePetShown, type Dish } from '../data/pet.ts';
import { toast } from '../nav.ts';
import { cx, IconButton } from '../parts/basics.tsx';
import { useWhere } from '../where.ts';
import { Adopt } from './Adopt.tsx';
import { HEIGHT, MOVES, PET_KINDS, WIDTH, type Move } from './moves.ts';
import { Report } from './Report.tsx';
import { Walker } from './walker.ts';

export default function Pet() {
  const pet = usePet();
  const shown = usePetShown();
  // Another animal starts its own life.
  return pet && shown ? <Living key={pet.kind} pet={pet} /> : null;
}

const SAYS: Record<Mood, string> = { starving: 'Weak with hunger', hungry: 'Hungry', fine: 'Doing well', full: 'Full and happy' };
const shapeWord = (weight: number) =>
  weight < 22 ? 'very thin' : weight < 36 ? 'thin' : weight > 78 ? 'very round' : weight > 64 ? 'round' : '';
const BITES: Record<Size, number> = { 1: 4, 2: 7, 3: 11 };
const DRAG = 4;
const PANEL = 330;
/** The empty part of its picture above the head. */
const HEAD_ROOM = 8;
/** How far a pointer has to stroke it for one heart. */
const STROKE = 90;
const isLate = (hour: number) => hour >= 22 || hour < 6;

interface Meal {
  dish: Dish;
  x: number;
  y: number;
  left: number;
}

function Living({ pet }: { pet: PetDoc }) {
  useNow(60_000);
  const body = bodyNow(pet);
  const mood = moodOf(body);
  const sleepy = isLate(new Date(useHour()).getHours());
  const weak = mood === 'starving';
  const { kind, name } = pet;

  const el = useRef<HTMLDivElement>(null);
  const walker = useRef<Walker>(null);
  const [panel, setPanel] = useState<PanelPlace | null>(null);
  const [held, setHeld] = useState(false);
  const [meal, setMeal] = useState<Meal>();
  const { hearts, love } = useHearts();

  useEffect(() => {
    const w = new Walker(el.current!, { kind, weak: false, sleepy: false });
    walker.current = w;
    // The ground can change under it: another app opens, the window changes size, or a card goes away.
    let timer: number | undefined;
    const settle = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => w.settle(), 160);
    };
    const stop = useWhere.subscribe(settle);
    addEventListener('resize', settle);
    addEventListener('scroll', settle, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      stop();
      removeEventListener('resize', settle);
      removeEventListener('scroll', settle, { capture: true });
      w.leave();
    };
  }, [kind]);
  useEffect(() => {
    walker.current!.nature = { kind, weak, sleepy };
  }, [kind, weak, sleepy]);

  const close = () => {
    setPanel(null);
    walker.current!.live();
  };
  const greet = () => {
    if (panel) return close();
    walker.current!.attend();
    const { x, y } = walker.current!.spot;
    const half = PANEL / 2 + 12;
    const left = Math.max(half, Math.min(innerWidth - half, x)) - PANEL / 2;
    // Above its head, or under its paws when it stands high up.
    setPanel(y > innerHeight / 2 ? { left, bottom: innerHeight - y + HEIGHT - HEAD_ROOM } : { left, top: y + 10 });
    love();
  };
  /** The food drops down next to it. The meal counts at once, so leaving early loses nothing. */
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
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { x: e.clientX, y: e.clientY, far: 0 };
  };
  const stroked = useRef(0);
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const start = from.current;
    if (!start) {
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

  // Hunger shows on its body: a thin pet is narrow, a well fed one is round.
  const width = body.weight < 50 ? 0.86 + body.weight * 0.0028 : 1 + (body.weight - 50) * 0.0026;
  const shape = shapeWord(body.weight);
  return (
    <>
      {meal && (
        <span className="food" style={{ transform: `translate(${meal.x}px, ${meal.y}px)` }}>
          <i className={`meal z${meal.dish.size}`} style={{ scale: 0.35 + meal.left * 0.65, opacity: meal.left ? 1 : 0 }}>
            {PET_KINDS[kind].food}
          </i>
        </span>
      )}
      <div ref={el} className={cx('pet', held && 'held', weak && 'weak')} data-move="stand" style={{ width: WIDTH, height: HEIGHT }}>
        <div className="pet-body">
          <i className="pet-shadow" />
          <div className="pet-turn" style={{ '--wide': width, '--high': 1 + (width - 1) * 0.25 } as CSSProperties}>
            {(Object.keys(MOVES) as Move[]).map((move) => (
              <i
                key={move}
                className={`strip s-${move}`}
                style={{ '--of': MOVES[move].pictures, '--ms': `${MOVES[move].ms}ms` } as CSSProperties}
              >
                <img src={`pets/${kind}-${move}.webp`} alt="" draggable={false} />
              </i>
            ))}
          </div>
        </div>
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
        {hearts.map(({ id, to }) => (
          <i key={id} className="heart" style={{ '--to': `${to}px` } as CSSProperties}>
            ♥
          </i>
        ))}
        {(mood === 'hungry' || weak) && !meal && !panel && <span className="wish glass">{PET_KINDS[kind].food}</span>}
      </div>
      {panel && (
        <PetPanel
          pet={pet}
          at={panel}
          says={`${SAYS[mood]}${shape && `, ${shape}`}`}
          full={body.full}
          mood={mood}
          onFeed={feed}
          onClose={close}
        />
      )}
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

interface PanelPlace {
  left: number;
  top?: number;
  bottom?: number;
}
interface PanelProps {
  pet: PetDoc;
  at: PanelPlace;
  says: string;
  full: number;
  mood: Mood;
  onFeed: (d: Dish) => void;
  onClose: () => void;
}
function PetPanel({ pet, at, says, full, mood, onFeed, onClose }: PanelProps) {
  const [changing, setChanging] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: globalThis.PointerEvent) => {
      const inside = box.current?.contains(e.target as Node) || (e.target as Element).closest('.pet-touch');
      if (!inside) onClose();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  });
  const hide = () => {
    hidePet(true);
    toast(`${pet.name} is taking a nap out of sight`, 'Undo', () => hidePet(false));
  };
  return (
    <div
      ref={box}
      className="pet-panel glass"
      role="dialog"
      aria-label={pet.name}
      style={{ width: PANEL, ...at }}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onClose())}
    >
      <header className="row">
        <span className="grow">
          <b>{pet.name}</b>
          <span className="mut">{says}</span>
        </span>
        <IconButton icon="edit" size={17} label="Change your pet" onClick={() => setChanging(!changing)} />
        <IconButton icon="eye" size={17} label="Hide for now" onClick={hide} />
      </header>
      <span
        className={cx('meter', mood)}
        role="meter"
        aria-label="How full"
        aria-valuenow={Math.round(full)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i style={{ transform: `scaleX(${full / 100})` }} />
      </span>
      {changing ? <Adopt onDone={() => setChanging(false)} /> : <Report food={PET_KINDS[pet.kind].food} onFeed={onFeed} />}
    </div>
  );
}
