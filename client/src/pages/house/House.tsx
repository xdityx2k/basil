// The pet's house: a window into its garden on the home screen, and the whole garden when you click it.
import { useEffect, useRef, useState } from 'react';
import { usePet, sendHome } from '../../data/pet.ts';
import { useBasil } from '../../data/store.ts';
import { fillScreen, leaveFull, useUi } from '../../nav.ts';
import { IconButton } from '../../parts/basics.tsx';
import { Menu } from '../../parts/overlay.tsx';
import { Adopt } from '../../pet/Adopt.tsx';
import { saysOf } from '../../pet/Living.tsx';
import { Meter } from '../../pet/PetPanel.tsx';
import type { Walker } from '../../pet/walker.ts';
import { PlaceForm } from './PlaceForm.tsx';
import { Scene } from './Scene.tsx';
import { useOutside, type Outside } from './weather.ts';

const degrees = ({ weather }: Outside) => weather && `${Math.round(weather.now)}°`;

export function HouseCard({ on }: { on: boolean }) {
  const pet = usePet();
  const outside = useOutside(on);
  const service = useBasil((s) => s.backend.weather);
  const isOpen = useUi((s) => s.full?.what === 'house');
  const box = useRef<HTMLElement>(null);
  const open = () => fillScreen('house', box.current!);
  return (
    <section className="house-card" ref={box} aria-label="Your pet’s house">
      <Scene outside={outside} pet={isOpen ? undefined : pet} />
      <button type="button" className="cover" aria-label={pet ? `Visit ${pet.name}’s house` : 'Visit the house'} onClick={open} />
      {outside.weather && (
        <b className="deg" title={`${outside.weather.phrase}, ${outside.place!.name}`}>
          {degrees(outside)}
        </b>
      )}
      {service && !outside.place && (
        <button type="button" className="btn sml" onClick={open}>
          Set your city
        </button>
      )}
      {!pet && <span className="tag-line">Nobody lives here yet</span>}
    </section>
  );
}

/** How long the ball lies there. */
const BALL = 3400;

export default function HouseFull() {
  const pet = usePet();
  const outside = useOutside(true);
  const service = useBasil((s) => s.backend.weather);
  const mind = useRef<Walker>(null);
  const [ball, setBall] = useState<{ x: number; key: number }>();
  const { weather, place, problem } = outside;
  useEffect(() => {
    if (!ball) return;
    const gone = setTimeout(() => setBall(undefined), BALL);
    return () => clearTimeout(gone);
  }, [ball]);
  const throwBall = (x: number) => {
    setBall({ x, key: Date.now() });
    void mind.current?.come(x);
  };
  return (
    <div className="house-full">
      <Scene outside={outside} pet={pet} full mind={mind} onLawn={pet && throwBall}>
        {ball && (
          <span className="ball" key={ball.key} style={{ left: ball.x }}>
            <i />
          </span>
        )}
      </Scene>
      <header>
        {weather && <b className="deg">{degrees(outside)}</b>}
        {service && (
          <Menu className="where" label="Change the place" button={place ? (problem ?? place.name) : 'Set your city'}>
            {(close) => <PlaceForm onDone={close} />}
          </Menu>
        )}
        {weather && (
          <a href={service!.credit.url} target="_blank" rel="noreferrer">
            {service!.credit.name}
          </a>
        )}
      </header>
      {pet ? (
        <footer className="glass">
          <span className="grow">
            <b>{pet.name}</b>
            <span className="mut">{saysOf(pet)}</span>
            <Meter pet={pet} />
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              sendHome(!pet.home);
              if (pet.home) leaveFull();
            }}
          >
            {pet.home ? 'Let out' : 'Stay home'}
          </button>
        </footer>
      ) : (
        <div className="move-in glass">
          <h2>Who moves in?</h2>
          <Adopt />
        </div>
      )}
      {pet && <p className="hint">Click {pet.name} to feed it, or the grass to throw a ball</p>}
      <IconButton icon="x" className="leave glass" label="Close" onClick={leaveFull} />
    </div>
  );
}
