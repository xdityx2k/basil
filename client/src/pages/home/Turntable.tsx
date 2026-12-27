// The turntable: a picture of it with everything on it that moves. In full screen all of it can be touched.
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import {
  drop,
  letGo,
  pickUpNeedle,
  progress,
  putAway,
  scratch,
  setSpeed,
  SWING,
  toggle,
  TURN,
  turnWith,
  useDeck,
} from '../../data/music.ts';
import { cx } from '../../parts/basics.tsx';

/** Where the arm turns, in parts of the picture. The numbers are those of tools/turntable.py. */
const PIVOT = { x: 0.8381, y: 0.203 };
const DISC = { x: 0.381, y: 0.5 };
/** The arm's angle where the music begins, and where it ends. */
const FIRST = 24.5;
const LAST = 44;
const angleAt = (part: number) => FIRST + (LAST - FIRST) * part;
const degrees = (radians: number) => (radians * 180) / Math.PI;

interface Props {
  label: ReactNode;
  /** It can be touched. */
  live?: boolean;
  /** Something else than the crate plays: then the arm and the platter only show that. */
  other?: { on: boolean };
}
export function Turntable({ label, live, other }: Props) {
  const { down, spinning, rpm, pitch } = useDeck();
  const box = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLSpanElement>(null);
  const arm = useRef<HTMLSpanElement>(null);
  const turning = useRef<Animation>(null);
  const isOther = !!other;

  useEffect(() => {
    const turn = disc.current!.animate({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, { duration: TURN, iterations: Infinity });
    // Far from its beginning, so that a hand can turn it back.
    turn.currentTime = TURN * 10_000;
    turning.current = turn;
    if (isOther) {
      turn.pause();
      return () => turn.cancel();
    }
    const leave = turnWith(turn);
    return () => {
      leave();
      turn.cancel();
    };
  }, [isOther]);
  useEffect(() => {
    if (!other) return;
    if (other.on) turning.current!.play();
    else turning.current!.pause();
  }, [other]);

  // The groove draws the arm slowly inwards.
  const playing = other ? other.on : down;
  useEffect(() => {
    const el = arm.current!;
    const put = (angle: number, ms: number, ease: string) => {
      el.style.transition = `transform ${ms}ms ${ease}`;
      el.style.transform = `rotate(${angle}deg)`;
    };
    if (!playing) return put(0, SWING, 'cubic-bezier(0.45, 0, 0.2, 1)');
    put(angleAt(isOther ? 0.1 : progress()), SWING, 'cubic-bezier(0.45, 0, 0.2, 1)');
    if (isOther) return;
    const creep = setInterval(() => put(angleAt(progress()), 1000, 'linear'), 1000);
    return () => clearInterval(creep);
  }, [playing, isOther]);

  /** The angle and distance of the pointer around a place, and whether it moved since. */
  const around = (e: PointerEvent, { x, y }: { x: number; y: number }) => {
    const r = box.current!.getBoundingClientRect();
    return [e.clientX - r.left - x * r.width, e.clientY - r.top - y * r.height] as const;
  };

  /* A hand on the record */
  const hand = useRef<{ angle: number; at: number; far: number } | null>(null);
  const holdDisc = (e: PointerEvent<HTMLElement>) => {
    const [x, y] = around(e, DISC);
    e.currentTarget.setPointerCapture(e.pointerId);
    hand.current = { angle: Math.atan2(y, x), at: e.timeStamp, far: 0 };
    scratch(0, 0);
  };
  const turnDisc = (e: PointerEvent) => {
    const h = hand.current;
    if (!h) return;
    const [x, y] = around(e, DISC);
    const angle = Math.atan2(y, x);
    const by = Math.atan2(Math.sin(angle - h.angle), Math.cos(angle - h.angle)) / (2 * Math.PI);
    const ms = Math.max(4, e.timeStamp - h.at);
    scratch(by, ms);
    Object.assign(h, { angle, at: e.timeStamp, far: h.far + Math.abs(by) });
  };
  const leaveDisc = () => {
    if (!hand.current) return;
    hand.current = null;
    letGo();
  };

  /* The arm in your hand */
  const swung = useRef<number | null>(null);
  const armAngle = (e: PointerEvent) => {
    const [x, y] = around(e, PIVOT);
    return Math.max(0, Math.min(LAST + 1, degrees(Math.atan2(-x, Math.max(1, y))) - 3));
  };
  const holdArm = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pickUpNeedle();
    swung.current = armAngle(e);
    arm.current!.classList.add('up');
  };
  const swingArm = (e: PointerEvent) => {
    if (swung.current == null) return;
    swung.current = armAngle(e);
    arm.current!.style.transition = 'none';
    arm.current!.style.transform = `rotate(${swung.current}deg)`;
  };
  const leaveArm = () => {
    if (swung.current == null) return;
    const angle = swung.current;
    swung.current = null;
    arm.current!.classList.remove('up');
    if (angle < FIRST - 4) {
      arm.current!.style.transition = `transform ${SWING}ms cubic-bezier(0.45, 0, 0.2, 1)`;
      arm.current!.style.transform = 'none';
      return putAway();
    }
    void drop(Math.max(0, Math.min(0.98, (angle - FIRST) / (LAST - FIRST))));
  };

  return (
    <div ref={box} className={cx('deck', live && 'live', (other ? other.on : spinning) && 'on')}>
      <img src="player/base.webp" alt="" draggable={false} />
      <span className="disc" ref={disc}>
        <span className="label">{label}</span>
      </span>
      <span className="arm" ref={arm}>
        <img src="player/arm.webp" alt="" draggable={false} />
        {live && !other && (
          <i title="Drag the needle" onPointerDown={holdArm} onPointerMove={swingArm} onPointerUp={leaveArm} onPointerCancel={leaveArm} />
        )}
      </span>
      {live && !other && (
        <>
          <span
            className="hold"
            title="Drag to scratch"
            onPointerDown={holdDisc}
            onPointerMove={turnDisc}
            onPointerUp={leaveDisc}
            onPointerCancel={leaveDisc}
          />
          <button
            type="button"
            className="knob"
            aria-label={spinning ? 'Stop the record' : 'Start the record'}
            title="Start and stop"
            onClick={toggle}
          />
          {([33, 45] as const).map((n) => (
            <button
              type="button"
              key={n}
              className={cx('rpm', `r${n}`, rpm === n && 'on')}
              aria-label={`${n} turns a minute`}
              aria-pressed={rpm === n}
              onClick={() => setSpeed({ rpm: n })}
            >
              {n}
            </button>
          ))}
          <input
            type="range"
            className="pitch"
            aria-label="Speed"
            title="Speed. Double click for normal."
            min={-1}
            max={1}
            step={0.01}
            value={pitch}
            onChange={(e) => setSpeed({ pitch: Math.abs(+e.target.value) < 0.06 ? 0 : +e.target.value })}
            onDoubleClick={() => setSpeed({ pitch: 0 })}
          />
        </>
      )}
    </div>
  );
}
