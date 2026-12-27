// The pet and its food. Everything you report as done lands in its bowl, and a bigger piece of work is a bigger meal.
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { PETS, type PetKind, type Size } from '../../../../../shared/model.ts';
import { moodOf, SIZES, type Mood } from '../../../../../shared/pet.ts';
import { usePerson } from '../../../data/people.ts';
import { adopt, bodyNow, giveMeal, useDishes, usePet, type Dish } from '../../../data/pet.ts';
import { patch, put, useBasil } from '../../../data/store.ts';
import { newId } from '../../../data/work.ts';
import { cx, IconButton, Segments } from '../../../parts/basics.tsx';
import type { BodyProps } from '../kinds.tsx';
import { Bowl, Food, PetArt, type Doing } from '../pet/PetArt.tsx';

const KIND_NAMES: Record<PetKind, string> = { cat: 'Cat', dog: 'Dog', rabbit: 'Rabbit', fox: 'Fox' };
const NAMES: Record<PetKind, string> = { cat: 'Miso', dog: 'Biscuit', rabbit: 'Mochi', fox: 'Maple' };

export default function PetWidget({ on }: BodyProps) {
  const pet = usePet();
  const [choosing, setChoosing] = useState(false);
  if (!pet || choosing) return <Adopt onDone={() => setChoosing(false)} />;
  return <Living on={on} onChange={() => setChoosing(true)} />;
}

function Adopt({ onDone }: { onDone: () => void }) {
  const old = usePet();
  const [kind, setKind] = useState<PetKind>(old?.kind ?? 'cat');
  const [name, setName] = useState(old?.name ?? '');
  const save = (e: FormEvent) => {
    e.preventDefault();
    adopt(kind, name.trim() || NAMES[kind]);
    onDone();
  };
  return (
    <form className="adopt" onSubmit={save}>
      <h2>{old ? 'Change your pet' : 'Adopt a pet'}</h2>
      <p className="mut">It eats the work you finish.</p>
      <div className="four" role="radiogroup" aria-label="Which pet">
        {PETS.map((k) => (
          <button type="button" key={k} role="radio" aria-checked={k === kind} aria-label={KIND_NAMES[k]} onClick={() => setKind(k)}>
            <PetArt kind={k} />
          </button>
        ))}
      </div>
      <div className="row">
        <input
          className="inp grow"
          aria-label="Its name"
          placeholder={NAMES[kind]}
          maxLength={20}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn pri">{old ? 'Save' : 'Adopt'}</button>
      </div>
    </form>
  );
}

const SAYS: Record<Mood, string> = { starving: 'Weak with hunger', hungry: 'Hungry', fine: 'Doing well', full: 'Full and happy' };
const shapeWord = (weight: number) =>
  weight < 22 ? 'very thin' : weight < 36 ? 'thin' : weight > 78 ? 'very round' : weight > 64 ? 'round' : '';
const isNight = (hour = new Date().getHours()) => hour >= 22 || hour < 6;
/** How often a pet in sight gets a little hungrier. */
const MINUTE = 60_000;

function useBody(on: boolean) {
  const pet = usePet()!;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => tick((n) => n + 1), MINUTE);
    return () => clearInterval(timer);
  }, [on]);
  return bodyNow(pet);
}

/** How many bites a meal takes, and how long one is. */
const BITES: Record<Size, number> = { 1: 4, 2: 6, 3: 9 };
const BITE = 460;
const FLIGHT = 620;
const HAPPY = 1500;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

function Living({ on, onChange }: { on: boolean; onChange: () => void }) {
  const pet = usePet()!;
  const body = useBody(on);
  const person = usePerson();
  const me = person(useBasil((s) => s.me)).id;
  const dishes = useDishes((who) => person(who).id === me);
  const [reporting, setReporting] = useState(false);
  const [doing, setDoing] = useState<Doing>('');
  const [eating, setEating] = useState<Dish>();
  /** How much is in the bowl, from 0 to 1. */
  const [left, setLeft] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const flying = useRef<HTMLSpanElement>(null);
  const { hearts, stroke } = useStroke();
  const mood = moodOf(body);
  const asleep = isNight() && !doing;

  /** The food flies into the bowl and is eaten bite by bite. The meal counts at once, so leaving early loses nothing. */
  const feed = async (d: Dish, from?: DOMRect) => {
    setEating(d);
    setDoing('waiting');
    const to = stage.current!.getBoundingClientRect();
    const start = from ?? new DOMRect(to.x + to.width / 2, to.bottom + 30, 0, 0);
    const [x, y] = [start.x + start.width / 2 - to.x - to.width / 2, start.y + start.height / 2 - to.bottom + 30];
    flying.current?.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(0.7)`, opacity: 1 },
        { transform: `translate(${x / 2}px, ${Math.min(y, 0) - 120}px) scale(1.25) rotate(150deg)`, opacity: 1, easing: 'ease-in' },
        { transform: 'translate(0, -8px) scale(0.8) rotate(330deg)', opacity: 1 },
      ],
      { duration: FLIGHT, easing: 'ease-out' },
    );
    await wait(FLIGHT);
    setLeft(1);
    await wait(260);
    setDoing('eating');
    giveMeal(d);
    const bites = BITES[d.size];
    for (let i = 1; i <= bites; i++) {
      await wait(BITE);
      setLeft(1 - i / bites);
    }
    setDoing('happy');
    await wait(HAPPY);
    setDoing('');
    setEating(undefined);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--look-x', String(((e.clientX - box.x) / box.width) * 2 - 1));
    e.currentTarget.style.setProperty('--look-y', String(((e.clientY - box.y) / box.height) * 2 - 0.9));
    stroke(e);
  };
  const shape = shapeWord(body.weight);
  const state = asleep && mood !== 'starving' ? 'Asleep' : SAYS[mood];
  return (
    <div className="pet">
      <div
        className="stage"
        ref={stage}
        data-still
        role="img"
        aria-label={`${pet.name}, your ${KIND_NAMES[pet.kind].toLowerCase()}. ${state}.`}
        onPointerMove={onMove}
        onPointerDown={stroke}
      >
        <PetArt
          kind={pet.kind}
          weight={body.weight}
          weak={mood === 'starving'}
          asleep={asleep}
          doing={hearts.length && !doing ? 'happy' : doing}
        />
        {(eating || mood === 'starving' || mood === 'hungry') && <Bowl kind={pet.kind} left={left} name={pet.name} />}
        <span className="flying" ref={flying} style={{ opacity: 0 }}>
          <Food kind={pet.kind} />
        </span>
        {doing === 'eating' &&
          [-34, 28, -18, 40].map((to, i) => (
            <i key={to} className="crumb" style={{ '--to': `${to}px`, animationDelay: `${0.3 + i * 0.11}s` } as CSSProperties} />
          ))}
        {(doing === 'happy' ? [-30, 6, 34] : hearts).map((to, i) => (
          <i
            key={to}
            className="heart"
            style={
              { '--to': `${(to % 40) / 2}px`, left: `calc(50% + ${to % 60}px)`, top: 24, animationDelay: `${i * 0.12}s` } as CSSProperties
            }
          >
            ♥
          </i>
        ))}
        {asleep && <i className="zz">z</i>}
      </div>
      <header>
        <button type="button" title="Change its name or kind" onClick={onChange}>
          <b>{pet.name}</b>
        </button>
        <span className="mut one">{eating ? `Eating ${eating.what}` : `${state}${shape && `, ${shape}`}`}</span>
        <span
          className={cx('meter', mood)}
          role="meter"
          aria-label="How full"
          aria-valuenow={Math.round(body.full)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ transform: `scaleX(${body.full / 100})` }} />
        </span>
      </header>
      {reporting ? (
        <Report
          onClose={() => setReporting(false)}
          onDone={(d) => {
            setReporting(false);
            void feed(d);
          }}
        />
      ) : (
        <footer data-still>
          <ul>
            {dishes.slice(0, 4).map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className={`dish z${d.size}`}
                  aria-label={`Feed it ${d.what}`}
                  disabled={!!doing}
                  onClick={(e) => void feed(d, e.currentTarget.getBoundingClientRect())}
                >
                  <Food kind={pet.kind} />
                </button>
                <span className="tip">
                  {d.what}
                  <small>{SIZES[d.size].name} meal</small>
                </span>
              </li>
            ))}
          </ul>
          {dishes.length > 4 && <span className="mut">+{dishes.length - 4}</span>}
          {!dishes.length && <span className="mut grow">Finish something to feed {pet.name}.</span>}
          <IconButton icon="plus" className="solid" label="Report something done" disabled={!!doing} onClick={() => setReporting(true)} />
        </footer>
      )}
    </div>
  );
}

/** Rubbing or pressing it brings out hearts. */
function useStroke() {
  const [hearts, setHearts] = useState<number[]>([]);
  const last = useRef(0);
  const stroke = (e: PointerEvent) => {
    const pressed = e.type === 'pointerdown' || e.buttons > 0;
    if (!pressed || Date.now() - last.current < 180) return;
    last.current = Date.now();
    const heart = Math.round(Math.random() * 1000) - 500;
    setHearts((h) => [...h.filter((x) => x !== heart).slice(-5), heart]);
    setTimeout(() => setHearts((h) => h.filter((x) => x !== heart)), 1200);
  };
  return { hearts, stroke };
}

const SIZE_OPTIONS = ([1, 2, 3] as Size[]).map((n) => ({ id: String(n), name: SIZES[n].name }));
/** "I finished this": something from your list, or anything else you write down. */
function Report({ onDone, onClose }: { onDone: (d: Dish) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [size, setSize] = useState<Size>(1);
  const open = useBasil((s) => s.tasks).filter((t) => !t.done && t.text.toLowerCase().includes(text.trim().toLowerCase()));
  const what = text.trim();
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!what) return;
    const { id } = put('tasks', { id: newId('k'), text: what, done: true, order: Date.now(), size });
    onDone({ id, what, size });
  };
  return (
    <form className="report" onSubmit={save} data-still onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="row">
        <b className="grow">What did you finish?</b>
        <IconButton icon="x" size={15} label="Close" onClick={onClose} />
      </div>
      <Segments label="How big was it" value={String(size)} options={SIZE_OPTIONS} onChange={(v) => setSize(Number(v) as Size)} />
      <div className="row">
        <input
          className="inp grow"
          autoFocus
          aria-label="What you finished"
          placeholder="Write it down"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn pri" disabled={!what}>
          Feed
        </button>
      </div>
      <ul className="lines">
        {open.slice(0, 2).map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => {
                patch('tasks', t.id, { done: true, size });
                onDone({ id: t.id, what: t.text, size });
              }}
            >
              <span className="one grow">{t.text}</span>
              <span className="mut">Done</span>
            </button>
          </li>
        ))}
      </ul>
    </form>
  );
}
