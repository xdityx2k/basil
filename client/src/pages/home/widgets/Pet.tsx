// The pet and its food. Everything you report as done lands in its bowl, and a bigger piece of work is a bigger meal.
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { PETS, type PetKind, type Size } from '../../../../../shared/model.ts';
import { moodOf, SIZES, type Mood } from '../../../../../shared/pet.ts';
import { usePerson } from '../../../data/people.ts';
import { adopt, bodyNow, giveMeal, useDishes, usePet, type Dish } from '../../../data/pet.ts';
import { patch, put, useBasil } from '../../../data/store.ts';
import { newId } from '../../../data/work.ts';
import { cx, IconButton, Segments } from '../../../parts/basics.tsx';
import type { BodyProps } from '../kinds.tsx';
import type { PetStage } from '../pet/stage.ts';
import { useStage } from '../useStage.ts';

const KIND_NAMES: Record<PetKind, string> = { cat: 'Cat', dog: 'Dog', rabbit: 'Rabbit', fox: 'Fox' };
const NAMES: Record<PetKind, string> = { cat: 'Miso', dog: 'Biscuit', rabbit: 'Mochi', fox: 'Maple' };

export function PetWidget({ on }: BodyProps) {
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
            <img src={`pets/${k}.webp`} alt="" draggable={false} />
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

function Living({ on, onChange }: { on: boolean; onChange: () => void }) {
  const pet = usePet()!;
  const body = useBody(on);
  const person = usePerson();
  const me = person(useBasil((s) => s.me)).id;
  const dishes = useDishes((who) => person(who).id === me);
  const [reporting, setReporting] = useState(false);
  const asleep = isNight();
  const { canvas, stage, failed } = useStage<PetStage>(on, async (el) => {
    const { PetStage } = await import('../pet/stage.ts');
    return new PetStage(el);
  });
  useEffect(() => void stage?.show(pet.kind), [stage, pet.kind]);
  useEffect(() => stage?.feel({ weight: (body.weight - 50) / 50, full: body.full / 100, asleep }), [stage, body.weight, body.full, asleep]);
  const toucher = useTouch(stage);

  const feed = (d: Dish, from?: DOMRect) => {
    const box = canvas.current?.getBoundingClientRect();
    if (stage && box) {
      const [x, y] = from ? [from.x + from.width / 2, from.y + from.height / 2] : [box.x + box.width / 2, box.bottom];
      void stage.feed(d.size, { x: ((x - box.x) / box.width) * 2 - 1, y: 1 - ((y - box.y) / box.height) * 2 });
    }
    giveMeal(d);
  };
  const mood = moodOf(body);
  const shape = shapeWord(body.weight);
  return (
    <div className="pet">
      {failed ? (
        <img className="still" src={`pets/${pet.kind}.webp`} alt="" draggable={false} />
      ) : (
        <canvas
          ref={canvas}
          data-still
          aria-label={`${pet.name}, your ${KIND_NAMES[pet.kind].toLowerCase()}. Stroke it, or throw the ball.`}
          {...toucher}
        />
      )}
      <header>
        <button type="button" title="Change its name or kind" onClick={onChange}>
          <b>{pet.name}</b>
        </button>
        <span className="mut">
          {asleep && mood !== 'starving' ? 'Asleep' : SAYS[mood]}
          {shape && `, ${shape}`}
        </span>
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
            feed(d);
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
                  onClick={(e) => feed(d, e.currentTarget.getBoundingClientRect())}
                >
                  <img src={`pets/food-${pet.kind}.webp`} alt="" draggable={false} />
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
          <IconButton icon="plus" className="solid" label="Report something done" onClick={() => setReporting(true)} />
        </footer>
      )}
    </div>
  );
}

/** Pointer moves on the canvas: it watches you, a rub is a stroke, a press on the ball throws it. */
function useTouch(stage?: PetStage) {
  const last = useRef({ x: 0, y: 0 });
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - box.x) / box.width) * 2 - 1, y: 1 - ((e.clientY - box.y) / box.height) * 2 };
  };
  return {
    onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
      if (!stage) return;
      const p = at(e);
      stage.look(p);
      const far = Math.hypot(e.clientX - last.current.x, e.clientY - last.current.y);
      e.currentTarget.style.cursor = stage.isOnBall(p.x, p.y) ? 'pointer' : stage.isOnPet(p.x, p.y) ? 'grab' : '';
      if (far < 7) return;
      last.current = { x: e.clientX, y: e.clientY };
      if (stage.isOnPet(p.x, p.y) && (e.buttons || e.pointerType !== 'mouse')) stage.stroke();
    },
    onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
      if (!stage) return;
      const p = at(e);
      if (stage.isOnBall(p.x, p.y)) stage.throwBall();
      else if (stage.isOnPet(p.x, p.y)) stage.poke();
    },
    onPointerLeave: () => stage?.look(null),
  };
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
