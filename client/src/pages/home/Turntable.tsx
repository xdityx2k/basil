// The record player: a photograph of it, with everything on it that moves laid over it. In full screen all of it can be touched.
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { drop, groove, letGo, pickUpNeedle, putAway, scratch, setSpeed, SWING, toggle, TURN, turnWith, useDeck } from '../../data/music.ts';
import { useWarm } from '../../data/pictures.ts';
import { cx } from '../../parts/basics.tsx';
import { EYE, flat, grooveAt, HIGH, lay, see, swingAt, swingTo, touch, WIDE, type Point } from './eye.ts';

/** Its pictures at full size. Until all of them are there, the small ones are. */
export const SHARP = ['room', 'record', 'arm', 'knob'].map((name) => `player/${name}.webp`);
const LABEL = 400;
const CENTRE = EYE.centre as Point;
const TOP = CENTRE[2];
/** How far the arm can swing, and what counts as putting it back. */
const FAR = EYE.step * (EYE.frames.count - 1);
const BACK = 9;
const { frames, arm: ARM, pivot, fader, travel, sleeve } = EYE;
const PIN = see(pivot as Point);

const lean = (sleeve.lean * Math.PI) / 180;
const UP: Point = [0, sleeve.size * Math.sin(lean), sleeve.size * Math.cos(lean)];
const COVER = 600;
const [sleeveX, sleeveY] = sleeve.at as [number, number];
const coverAt = lay(
  [sleeveX - sleeve.size / 2 + UP[0], sleeveY - 0.028 + UP[1], sleeve.ground + UP[2]],
  [sleeve.size, 0, 0],
  [-UP[0], -UP[1], -UP[2]],
  COVER,
  COVER,
);
const labelAt = flat(CENTRE, 0.49, LABEL);
const button = (x: number, y: number, half: number, z = 0.06) => ({ transform: flat([x, y, z], half, 100) });
const faderAt = lay([fader[0]! - 0.16, fader[1]! - travel / 2 - 0.08, 0.13], [0, travel + 0.16, 0], [0.32, 0, 0], 300, 90);
/** The knob goes up and down its slot. */
const knobAt = (pitch: number) => {
  const [here, there] = [see(fader as Point), see([fader[0]!, fader[1]! + (pitch * travel) / 2, fader[2]!])];
  return `translate(${there.x - here.x}px, ${there.y - here.y}px)`;
};
const box = ([x, y, w, shape]: number[]): CSSProperties => ({ left: x! * WIDE, top: y! * HIGH, width: w! * WIDE, aspectRatio: shape });

interface Props {
  /** The front of the sleeve. Its middle is also the label on the record. */
  cover: ReactNode;
  label?: ReactNode;
  /** It can be touched. */
  live?: boolean;
  /** Something else than the crate plays: then the arm and the platter only show that. */
  other?: { on: boolean };
}
export function Turntable({ cover, label = cover, live, other }: Props) {
  const { down, dropped, spinning, rpm, pitch } = useDeck();
  const whole = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  const turning = useRef<Animation>(null);
  const arm = useArm();
  const isOther = !!other;
  const isSharp = useWarm(live ? SHARP : []) && live;
  const size = isSharp ? '' : '-small';

  useLayoutEffect(() => {
    const fit = () => (scene.current!.style.scale = String(whole.current!.clientWidth / WIDE));
    const watch = new ResizeObserver(fit);
    watch.observe(whole.current!);
    return () => watch.disconnect();
  }, []);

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
  const { swing } = arm;
  useEffect(() => {
    if (!playing) return swing(0);
    if (isOther) return swing(swingTo(0.4));
    swing(swingTo(groove()), dropped.ms);
    let creep: number | undefined;
    const landed = setTimeout(() => (creep = window.setInterval(() => swing(swingTo(groove()), 0), 500)), dropped.ms + 60);
    return () => {
      clearTimeout(landed);
      clearInterval(creep);
    };
  }, [playing, isOther, dropped, swing]);

  /** Where on the table the pointer is, at this height. */
  const place = (e: PointerEvent, z: number) => {
    const r = whole.current!.getBoundingClientRect();
    return touch((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, z);
  };

  /* A hand on the record */
  const hand = useRef<{ angle: number; at: number } | null>(null);
  const angleOf = (e: PointerEvent) => {
    const { x, y } = place(e, TOP);
    return Math.atan2(CENTRE[1] - y, x - CENTRE[0]);
  };
  const holdDisc = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    hand.current = { angle: angleOf(e), at: e.timeStamp };
    scratch(0, 0);
  };
  const turnDisc = (e: PointerEvent) => {
    const h = hand.current;
    if (!h) return;
    const angle = angleOf(e);
    const by = Math.atan2(Math.sin(angle - h.angle), Math.cos(angle - h.angle)) / (2 * Math.PI);
    scratch(by, Math.max(4, e.timeStamp - h.at));
    hand.current = { angle, at: e.timeStamp };
  };
  const leaveDisc = () => {
    if (!hand.current) return;
    hand.current = null;
    letGo();
  };

  /* The arm in your hand */
  const swung = useRef<number | null>(null);
  const holdArm = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pickUpNeedle();
    swung.current = arm.angle();
    arm.lift(true);
  };
  const swingArm = (e: PointerEvent) => {
    if (swung.current == null) return;
    swung.current = Math.max(0, Math.min(FAR, swingAt(place(e, 0.42))));
    arm.swing(swung.current, 0);
  };
  const leaveArm = () => {
    if (swung.current == null) return;
    const angle = swung.current;
    swung.current = null;
    arm.lift(false);
    if (angle > BACK) return void drop(Math.max(0, grooveAt(angle)));
    arm.swing(0);
    putAway();
  };

  return (
    <div ref={whole} className={cx('deck', live && 'live')}>
      <div className="scene" ref={scene}>
        <img className="room" src={`player/room${size}.webp`} alt="" draggable={false} />
        <div className="front" style={{ transform: coverAt }}>
          {cover}
        </div>
        {/* The edge of the stand, in front of the sleeve. */}
        <img className="room lip" src={`player/room${size}.webp`} alt="" draggable={false} />
        <img className="layer" style={box(EYE.record)} src={`player/record${size}.webp`} alt="" draggable={false} />
        <div className="label" style={{ transform: labelAt }}>
          <div ref={disc}>{label}</div>
        </div>
        <img className="layer pin" style={box(EYE.record)} src={`player/record${size}.webp`} alt="" draggable={false} />
        <div style={{ transform: knobAt(pitch) }}>
          <img className="layer" style={box(EYE.knob)} src={`player/knob${size}.webp`} alt="" draggable={false} />
        </div>
        {live && !other && (
          <>
            <span
              className="hold"
              style={{ transform: flat(CENTRE, 1.5, 100) }}
              title="Drag to scratch"
              onPointerDown={holdDisc}
              onPointerMove={turnDisc}
              onPointerUp={leaveDisc}
              onPointerCancel={leaveDisc}
            />
            <button
              type="button"
              style={button(-1.93, -1.44, 0.21, 0.075)}
              aria-label={spinning ? 'Stop the record' : 'Start the record'}
              title="Start and stop"
              onClick={toggle}
            />
            {([33, 45] as const).map((n, i) => (
              <button
                type="button"
                key={n}
                className={cx('rpm', rpm === n && 'on')}
                style={button(-1.47 + i * 0.27, -1.6, 0.1, 0.054)}
                aria-label={`${n} turns a minute`}
                title={`${n} turns a minute`}
                aria-pressed={rpm === n}
                onClick={() => setSpeed({ rpm: n })}
              />
            ))}
            <input
              type="range"
              className="pitch"
              style={{ transform: faderAt }}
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
        <div
          className="arm"
          ref={arm.box}
          style={{ ...box(ARM), transformOrigin: `${PIN.x - ARM[0]! * WIDE}px ${PIN.y - ARM[1]! * HIGH}px` }}
        >
          <img src={`player/arm${size}.webp`} alt="" draggable={false} style={{ width: `${frames.across * 100}%` }} />
        </div>
        {live && !other && (
          <i
            ref={arm.grip}
            title="Drag the needle"
            onPointerDown={holdArm}
            onPointerMove={swingArm}
            onPointerUp={leaveArm}
            onPointerCancel={leaveArm}
          />
        )}
      </div>
    </div>
  );
}

/** The arm was photographed at every second degree. The nearest picture is shown, and turned by the little that is left. */
function useArm() {
  const box = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLElement>(null);
  const made = useRef<{ angle: () => number; swing: (to: number, ms?: number) => void; lift: (up: boolean) => void }>(null);
  if (!made.current) {
    let at = 0;
    let frame = 0;
    const show = (angle: number) => {
      at = angle;
      const n = Math.max(0, Math.min(frames.count - 1, Math.round(angle / EYE.step)));
      const [column, row] = [n % frames.across, Math.floor(n / frames.across)];
      const strip = box.current!.firstElementChild as HTMLElement;
      strip.style.transform = `translate(${(-100 * column) / frames.across}%, ${(-100 * row) / frames.down}%)`;
      box.current!.style.rotate = `${(angle - n * EYE.step).toFixed(3)}deg`;
      if (!grip.current) return;
      const turn = ((EYE.rest - angle) * Math.PI) / 180;
      const head = see([pivot[0]! + EYE.reach * Math.cos(turn), pivot[1]! + EYE.reach * Math.sin(turn), 0.42]);
      grip.current.style.translate = `${head.x}px ${head.y}px`;
    };
    made.current = {
      angle: () => at,
      swing(to, ms = SWING) {
        cancelAnimationFrame(frame);
        if (!ms || matchMedia('(prefers-reduced-motion: reduce)').matches) return show(to);
        const from = at;
        const start = performance.now();
        const step = (time: number) => {
          const part = Math.min(1, Math.max(0, (time - start) / ms));
          show(from + (to - from) * (part * part * (3 - 2 * part)));
          if (part < 1) frame = requestAnimationFrame(step);
        };
        show(from);
        frame = requestAnimationFrame(step);
      },
      lift: (up) => box.current!.classList.toggle('up', up),
    };
  }
  return { box, grip, ...made.current };
}
