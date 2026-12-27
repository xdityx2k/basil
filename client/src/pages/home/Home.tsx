// The first thing you see: what waits for feedback, what is yours to do, and a few things to keep you company.
import { lazy, Suspense, type ReactNode } from 'react';
import type { Ticket } from '../../../../shared/model.ts';
import { useHour } from '../../data/clock.ts';
import { usePerson } from '../../data/people.ts';
import { usePet } from '../../data/pet.ts';
import { get, put, useBasil, useLevel } from '../../data/store.ts';
import { finish, useTodos, type Todo } from '../../data/todo.ts';
import { addTask, coverOf, isWaiting, pickUp, useRounds } from '../../data/work.ts';
import { go, press, toast } from '../../nav.ts';
import { useOpenApp } from '../../where.ts';
import { AddLine, Avatar, Bar, Check, cx, Picture, Ring, TeamName } from '../../parts/basics.tsx';
import { Cycles } from '../../parts/Cycles.tsx';
import { Due } from '../../parts/Due.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { Menu, MenuItem } from '../../parts/overlay.tsx';
import { Adopt } from '../../pet/Adopt.tsx';
import { Player } from './Player.tsx';
import { WeatherCard } from './Weather.tsx';

const TossCard = lazy(() => import('./Toss.tsx'));

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const COVERS = 3;
const LINES = 7;

const EXTRAS = [
  { id: 'music', name: 'Record player' },
  { id: 'weather', name: 'Weather' },
  { id: 'toss', name: 'Paper toss' },
  { id: 'pet', name: 'Your pet' },
];
const NONE: string[] = [];
const useHidden = () => useBasil((s) => s.prefs.find((p) => p.id === 'home')?.shut ?? NONE);

export function Home() {
  const on = useOpenApp() === 'home';
  const hidden = useHidden();
  const pet = usePet();
  const today = new Date(useHour()).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const shows = (id: string) => !hidden.includes(id);
  const mayAsk = useLevel('tickets') > 0;
  return (
    <>
      <Bar title={today}>
        <WhatShows hidden={hidden} />
      </Bar>
      <div className="body">
        <div className={cx('home', !EXTRAS.some((x) => shows(x.id) && !(x.id === 'pet' && pet)) && 'alone')}>
          <div className="home-main">
            {mayAsk && <Waiting />}
            <UpNext />
            <ToPickUp />
          </div>
          <aside>
            {shows('music') && <Player on={on} />}
            {shows('weather') && <WeatherCard on={on} />}
            {shows('toss') && (
              <Suspense>
                <TossCard />
              </Suspense>
            )}
            {shows('pet') && !pet && <AdoptCard />}
          </aside>
        </div>
      </div>
    </>
  );
}

const AdoptCard = () => (
  <section className="adopt-card">
    <h2>Adopt a pet</h2>
    <p className="mut">It walks around while you work, and eats what you finish.</p>
    <Adopt />
  </section>
);

const WhatShows = ({ hidden }: { hidden: string[] }) => (
  <Menu className="ib" label="What shows here" end button={<Symbol name="widgets" />}>
    {() => (
      <ul>
        {EXTRAS.map((x) => (
          <MenuItem
            key={x.id}
            on={!hidden.includes(x.id)}
            onClick={() =>
              put('prefs', { id: 'home', shut: hidden.includes(x.id) ? hidden.filter((id) => id !== x.id) : [...hidden, x.id] })
            }
          >
            {x.name}
          </MenuItem>
        ))}
      </ul>
    )}
  </Menu>
);

/** The greeting, and the designs that need someone to look at them. */
function Waiting() {
  const waiting = useBasil((s) => s.tickets).filter((t) => t.stage === 'feedback');
  const me = usePerson()(useBasil((s) => s.me));
  const hour = new Date(useHour()).getHours();
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const n = waiting.length;
  return (
    <section>
      <p className="hello">
        Good {part}
        {me.named && `, ${me.first}`}.{' '}
        <span>{n ? `${NUMBERS[n] ?? n} ${n === 1 ? 'design needs' : 'designs need'} feedback.` : 'No design is waiting on you.'}</span>
      </p>
      {n > 0 && (
        <div className="shots">
          {waiting.slice(0, COVERS).map((t) => (
            <Shot key={t.id} ticket={t} />
          ))}
        </div>
      )}
    </section>
  );
}
function Shot({ ticket: t }: { ticket: Ticket }) {
  const rounds = useRounds(t.id);
  return (
    <button type="button" className="shot" {...press(() => go(t.id))}>
      <Picture round={coverOf(rounds)} phone={t.phone} />
      <span className="cap">
        <b className="one">{t.title}</b>
        <Cycles ticket={t.id} />
      </span>
    </button>
  );
}

const Section = ({ title, n, children }: { title: string; n: number; children: ReactNode }) => (
  <section>
    <h2>
      {title}
      {n > 0 && <span className="mut">{n}</span>}
    </h2>
    {children}
  </section>
);

/** Everything in your inbox that isn't done, to check off right here. */
function UpNext() {
  const open = useTodos().filter((t) => !t.done);
  return (
    <Section title="Up next" n={open.length}>
      <ul className="nexts">
        {open.slice(0, LINES).map((t) => (
          <Next key={t.id} todo={t} />
        ))}
      </ul>
      <AddLine placeholder="Add a task, use # for tags" onAdd={(text) => addTask(text)} />
      {open.length > LINES && (
        <button type="button" className="ghost" {...press(() => go('inbox'))}>
          See all {open.length}
        </button>
      )}
    </Section>
  );
}
function Next({ todo: t }: { todo: Todo }) {
  const me = useBasil((s) => s.me);
  return (
    <li className={cx(t.unread && 'unread')}>
      <Check label={t.title} onClick={() => toast('Done', 'Undo', finish(t))} />
      <button type="button" className="line" {...press(() => go(`inbox/${t.id}`))}>
        <span className="one">{t.title}</span>
        <span className="grow mut one">{t.says}</span>
        {t.kind === 'ticket' && <Due ticket={t.ticket} />}
        {t.who && t.who !== me && <Avatar who={t.who} size={22} />}
      </button>
    </li>
  );
}

/** Work that is waiting for a designer: the soonest needed first, then the longest wait. */
function ToPickUp() {
  const isDesigner = useLevel('tickets') === 2;
  const key = (t: Ticket) => `${t.due || '9999'} ${t.at}`;
  const waiting = useBasil((s) => s.tickets)
    .filter((t) => isWaiting(t) && t.by !== get().me)
    .sort((a, b) => (key(a) < key(b) ? -1 : 1));
  if (!isDesigner || !waiting.length) return null;
  return (
    <Section title="Waiting for a designer" n={waiting.length}>
      <ul className="nexts">
        {waiting.slice(0, LINES).map((t) => (
          <li key={t.id}>
            <span className="check">
              <Ring stage={t.stage} size={18} />
            </span>
            <button type="button" className="line" {...press(() => go(t.id))}>
              <span className="one grow">{t.title}</span>
              <TeamName id={t.from} />
              <Due ticket={t} />
            </button>
            <button type="button" className="btn sml" onClick={() => toast(`${t.title} is yours`, 'Undo', pickUp(t))}>
              Pick up
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
