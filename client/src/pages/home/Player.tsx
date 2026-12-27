// The record player on the home screen. It plays right here, and opens in full to touch everything.
import { useRef } from 'react';
import { play, step, toggle, useDeck } from '../../data/music.ts';
import { fillScreen } from '../../nav.ts';
import { IconButton } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { discOf } from './records.tsx';
import { Turntable } from './Turntable.tsx';

export function Player() {
  const { disc: id, spinning } = useDeck();
  const disc = discOf(id);
  const box = useRef<HTMLDivElement>(null);
  return (
    <section className="music" aria-label="Music">
      <div className="card-of" ref={box}>
        <Turntable label={disc.cover} />
        <button type="button" className="cover" aria-label="Open the record player" onClick={() => fillScreen('music', box.current!)} />
      </div>
      <div className="playing">
        <span className="grow">
          <b className="one">{disc.name}</b>
          <span className="mut one">{disc.about}</span>
        </span>
        <Controls on={spinning} onPlay={toggle} onStep={step} />
      </div>
    </section>
  );
}

export const Controls = ({ on, onPlay = () => play(), onStep }: { on: boolean; onPlay?: () => void; onStep: (n: number) => void }) => (
  <>
    <IconButton icon="skip" className="flipped" size={19} label="Previous" onClick={() => onStep(-1)} />
    <button type="button" className="play" aria-label={on ? 'Pause' : 'Play'} onClick={onPlay}>
      <Symbol name={on ? 'pause' : 'play'} size={18} weight={on ? 3.4 : 1.5} />
    </button>
    <IconButton icon="skip" size={19} label="Next" onClick={() => onStep(1)} />
  </>
);
