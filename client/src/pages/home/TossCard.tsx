// Paper toss on the home screen: a look into the room. The game is played on the whole screen.
import { useEffect, useRef } from 'react';
import { useDark } from '../../data/look.ts';
import { useBasil } from '../../data/store.ts';
import { fillScreen } from '../../nav.ts';
import { TossGame } from './game.ts';

const nothing = () => {};
const QUIET = { onThrow: nothing, onLand: nothing, onWind: nothing };

export function TossCard() {
  const best = useBasil((s) => s.prefs.find((p) => p.id === 'toss')?.best ?? 0);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dark = useDark();
  useEffect(() => {
    const still = new TossGame(canvas.current!, QUIET);
    still.look(dark);
    const watch = new ResizeObserver(() => still.resize());
    watch.observe(canvas.current!);
    return () => {
      watch.disconnect();
      still.free();
    };
  }, [dark]);
  return (
    <div className="toss" ref={box}>
      <canvas ref={canvas} aria-hidden="true" />
      <span className="toss-name">
        <b>Paper toss</b>
        <span>{best ? `Best ${best} in a row` : 'Aim into the wind'}</span>
      </span>
      <button type="button" className="cover" aria-label="Play paper toss" onClick={() => fillScreen('toss', box.current!)} />
    </div>
  );
}
