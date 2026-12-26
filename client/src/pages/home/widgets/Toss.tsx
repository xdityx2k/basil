import { useEffect, useRef, useState } from 'react';
import { get, put, useBasil } from '../../../data/store.ts';
import { cx } from '../../../parts/basics.tsx';
import { Symbol } from '../../../parts/icons.tsx';
import type { BodyProps } from '../kinds.tsx';
import type { TossGame } from '../toss/game.ts';
import { useDark, useStage } from '../useStage.ts';

const best = () => get().prefs.find((p) => p.id === 'toss')?.best ?? 0;
/** Saving waits until a run is over, or this long after the last hit. */
const SOON = 4000;

export function TossWidget({ on }: BodyProps) {
  const [wind, setWind] = useState(0);
  const [streak, setStreak] = useState(0);
  const [thrown, setThrown] = useState(false);
  const [said, setSaid] = useState<{ hit: boolean; n: number }>();
  const record = useBasil((s) => s.prefs.find((p) => p.id === 'toss')?.best ?? 0);
  const run = useRef(0);
  const { canvas, stage, failed } = useStage<TossGame>(on, async (el) => {
    const { TossGame } = await import('../toss/game.ts');
    return new TossGame(el, {
      onWind: setWind,
      onThrow: () => setThrown(true),
      onLand(hit) {
        run.current = hit ? run.current + 1 : 0;
        setStreak(run.current);
        setSaid((s) => ({ hit, n: (s?.n ?? 0) + 1 }));
      },
    });
  });
  const dark = useDark();
  useEffect(() => stage?.look(dark), [stage, dark]);
  useEffect(() => {
    if (streak <= best()) return;
    const save = setTimeout(() => put('prefs', { id: 'toss', best: streak }), SOON);
    return () => {
      clearTimeout(save);
      // Lost, or gone: this was the run's last score.
      if (!run.current || !canvas.current) put('prefs', { id: 'toss', best: Math.max(best(), streak) });
    };
  }, [streak, canvas]);

  if (failed)
    return (
      <div className="w-ask">
        <p>Paper toss needs 3D graphics.</p>
        <span className="mut">They are switched off in this browser.</span>
      </div>
    );
  return (
    <div className="toss" data-still>
      <canvas ref={canvas} aria-label="Paper toss. Flick upwards to throw." />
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
          {said.hit ? (streak > 1 ? `${streak} in a row` : 'In') : 'Missed'}
        </strong>
      )}
      {!thrown && <span className="w-hint">Flick the paper up. Mind the wind.</span>}
    </div>
  );
}
