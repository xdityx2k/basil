// The record player on the home screen. It plays right here, and opens in full to touch everything.
import { useRef } from 'react';
import '../../data/device.ts';
import { ALBUMS, albumOf } from '../../data/library.ts';
import { play, step, toggle, useDeck } from '../../data/music.ts';
import { useWarm, warm } from '../../data/pictures.ts';
import { fillScreen } from '../../nav.ts';
import { IconButton } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { SHARP, Turntable } from './Turntable.tsx';

const coverOf = (id: string) => `covers/${id}.webp`;
const smallCoverOf = (id: string) => `covers/${id}-small.webp`;
/** Everything the full player shows first. */
const getReady = (id: string) => [...ALBUMS.map((a) => smallCoverOf(a.id)), coverOf(id), ...SHARP].forEach(warm);
export function Cover({ id, small }: { id: string; small?: boolean }) {
  const isSharp = useWarm(small ? [] : [coverOf(id)]) && !small;
  return <img src={isSharp ? coverOf(id) : smallCoverOf(id)} alt="" draggable={false} decoding="sync" />;
}
export const Label = ({ id }: { id: string }) => <img src={`covers/${id}-label.webp`} alt="" draggable={false} />;

export function Player() {
  const { album: id, song, spinning } = useDeck();
  const album = albumOf(id);
  const box = useRef<HTMLDivElement>(null);
  const { name, by } = album.songs[song]!;
  return (
    <section className="music" aria-label="Music">
      <div className="player-card" ref={box} onPointerEnter={() => getReady(id)}>
        <Turntable cover={<Cover id={id} small />} label={<Label id={id} />} />
        <button type="button" className="cover" aria-label="Open the record player" onClick={() => fillScreen('music', box.current!)} />
      </div>
      <div className="playing">
        <span className="grow">
          <b className="one">{name}</b>
          <span className="mut one">{by ?? album.by}</span>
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
