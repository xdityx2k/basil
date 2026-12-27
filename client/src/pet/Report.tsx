// "I finished this": work that is waiting to be eaten, something from your list, or anything else you write down.
import { useState, type FormEvent } from 'react';
import type { Size } from '../../../shared/model.ts';
import { SIZES } from '../../../shared/pet.ts';
import { usePerson } from '../data/people.ts';
import { useDishes, type Dish } from '../data/pet.ts';
import { patch, put, useBasil } from '../data/store.ts';
import { newId } from '../data/work.ts';
import { Segments } from '../parts/basics.tsx';

const SIZE_OPTIONS = ([1, 2, 3] as Size[]).map((n) => ({ id: String(n), name: SIZES[n].name }));
const MOST = 3;

export function Report({ food, onFeed }: { food: string; onFeed: (d: Dish) => void }) {
  const person = usePerson();
  const me = person(useBasil((s) => s.me)).id;
  const dishes = useDishes((who) => person(who).id === me);
  const [text, setText] = useState('');
  const [size, setSize] = useState<Size>(1);
  const what = text.trim();
  const open = useBasil((s) => s.tasks).filter((t) => !t.done && t.text.toLowerCase().includes(what.toLowerCase()));
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!what) return;
    const { id } = put('tasks', { id: newId('k'), text: what, done: true, order: Date.now(), size });
    onFeed({ id, what, size });
  };
  return (
    <form className="report" onSubmit={save}>
      {dishes.length > 0 && (
        <>
          <h3>Finished, and not eaten yet</h3>
          <ul>
            {dishes.slice(0, MOST).map((d) => (
              <li key={d.id}>
                <button type="button" className="mi" onClick={() => onFeed(d)}>
                  <i className={`meal z${d.size}`}>{food}</i>
                  <span className="one grow">{d.what}</span>
                  <span className="mut">{SIZES[d.size].name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>What else did you finish?</h3>
      <input
        className="inp"
        aria-label="What you finished"
        placeholder="Write it down, or pick one below"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {open.length > 0 && (
        <ul>
          {open.slice(0, MOST - 1).map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="mi"
                onClick={() => {
                  patch('tasks', t.id, { done: true, size });
                  onFeed({ id: t.id, what: t.text, size });
                }}
              >
                <span className="one grow">{t.text}</span>
                <span className="mut">Done</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <Segments label="How big was it" value={String(size)} options={SIZE_OPTIONS} onChange={(v) => setSize(Number(v) as Size)} />
        <span className="grow" />
        <button className="btn pri" disabled={!what}>
          Feed
        </button>
      </div>
    </form>
  );
}
