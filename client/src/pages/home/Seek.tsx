// How far the song is, and a way to go somewhere else in it. It moves by itself, without drawing the rest of the player again.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { albumOf, lengthOf } from '../../data/library.ts';
import { progress, seek, useDeck } from '../../data/music.ts';

export const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const EVERY = 250;
/** How far an arrow key goes, in seconds. */
const STEP = 5;

export function Seek() {
  const { album, song: n, spinning, down, dropped } = useDeck();
  const song = albumOf(album).songs[n]!;
  const long = Math.round(lengthOf(song));
  /** How much of it has been played, from 0 to 1. */
  const [part, setPart] = useState(0);
  const at = part * long;
  /** Your hand is on it: it follows the hand, and the needle only goes there once you let go. */
  const isHeld = useRef(false);
  const bar = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const read = () => isHeld.current || setPart(progress());
    read();
    if (!spinning || !down) return;
    const timer = setInterval(read, EVERY);
    return () => clearInterval(timer);
  }, [song, spinning, down, dropped]);

  const { current: land } = useRef(() => {
    if (!isHeld.current) return;
    isHeld.current = false;
    seek(+bar.current!.value);
  });
  // The browser's own `change`, for whoever moves it without a pointer. React's onChange comes with every move.
  useEffect(() => {
    const el = bar.current!;
    el.addEventListener('change', land);
    return () => el.removeEventListener('change', land);
  }, [land]);
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP }[e.key];
    if (!by) return;
    e.preventDefault();
    seek(Math.max(0, Math.min(long - 1, at + by)));
  };
  return (
    <div className="seek" style={{ '--at': part } as object}>
      <span>{minutes(at)}</span>
      <label>
        <i />
        <input
          ref={bar}
          type="range"
          max={long - 1}
          step="any"
          value={at}
          aria-label={`Where you are in ${song.name}`}
          aria-valuetext={`${minutes(at)} of ${minutes(long)}`}
          onInput={(e) => {
            isHeld.current = true;
            setPart(+e.currentTarget.value / long);
          }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerUp={land}
          onKeyDown={onKeyDown}
        />
      </label>
      <span>−{minutes(long - Math.floor(at))}</span>
    </div>
  );
}
