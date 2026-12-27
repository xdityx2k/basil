// Paper toss, on the whole screen.
import { useEffect, useRef, useState } from 'react';
import { useDark } from '../../data/look.ts';
import { get, put, useBasil } from '../../data/store.ts';
import { leaveFull } from '../../nav.ts';
import { cx, IconButton } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { TossGame } from './game.ts';

const best = () => get().prefs.find((p) => p.id === 'toss')?.best ?? 0;
/** Saving waits until a run is over, or this long after the last hit. */
const SOON = 4000;

export default function TossFull() {
  const [wind, setWind] = useState(0);
  const [streak, setStreak] = useState(0);
  const [thrown, setThrown] = useState(false);
  const [said, setSaid] = useState<{ hit: boolean; n: number }>();
  const record = useBasil((s) => s.prefs.find((p) => p.id === 'toss')?.best ?? 0);
  const run = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<TossGame>(null);
  const dark = useDark();
  useEffect(() => {
    const el = canvas.current!;
    const playing = new TossGame(el, {
      onWind: setWind,
      onThrow: () => setThrown(true),
      onLand(hit) {
        run.current = hit ? run.current + 1 : 0;
        setStreak(run.current);
        setSaid((s) => ({ hit, n: (s?.n ?? 0) + 1 }));
      },
    });
    game.current = playing;
    el.focus();
    const watch = new ResizeObserver(() => playing.resize());
    watch.observe(el);
    return () => {
      watch.disconnect();
      playing.free();
    };
  }, []);
  useEffect(() => game.current!.look(dark), [dark]);
  useEffect(() => {
    if (streak <= best()) return;
    const save = setTimeout(() => put('prefs', { id: 'toss', best: streak }), SOON);
    return () => {
      clearTimeout(save);
      // Lost, or gone: this was the run's last score.
      if (!run.current || !canvas.current) put('prefs', { id: 'toss', best: Math.max(best(), streak) });
    };
  }, [streak, canvas]);

  return (
    <div className="toss full">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Paper toss. Flick upwards to throw, or press Space to throw straight ahead."
        onKeyDown={(e) => {
          if (e.key !== ' ') return;
          e.preventDefault();
          game.current!.throwAt(0);
        }}
      />
      <span className="score">
        <b key={streak}>{streak}</b>
        <span>Best {Math.max(record, streak)}</span>
      </span>
      <span className="windy" aria-label={`Wind ${Math.abs(wind).toFixed(1)} to the ${wind < 0 ? 'left' : 'right'}`}>
        <span className={cx(wind < 0 && 'left')}>
          <Symbol name="right" size={16} weight={2} />
        </span>
        {Math.abs(wind).toFixed(1)}
      </span>
      {said && (
        <strong key={said.n} className={cx('call', said.hit && 'hit')} role="status">
          {said.hit ? (streak > 1 ? `${streak} in a row` : 'In!') : 'Missed'}
        </strong>
      )}
      {!thrown && (
        <span className="w-hint">
          <span>Drag up, let go</span>
          <span>Aim into the wind</span>
        </span>
      )}
      <IconButton icon="x" className="leave glass" label="Close" onClick={leaveFull} />
    </div>
  );
}
