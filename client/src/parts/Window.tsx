// One app in a window of its own, like on a Mac: drag it by its top strip, pull its edges, and close, minimise or zoom it.
import { memo, useLayoutEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { close, InApp, MIN, minimise, placeWindow, raise, useShell, zoom, type Box } from '../windows.ts';
import { cx } from './basics.tsx';
import { Symbol } from './icons.tsx';

const EDGES = ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw'];
/** Kept free around the windows: the menu bar above, the dock below. */
const TOP = 32;
const DOCK = 92;
const SIDE = 10;
/** How far each new window opens from the last. */
const STEP = 26;
/** What stays in reach when a window is dragged off the side. */
const REACH = 140;

const clamp = (n: number, least: number, most: number) => Math.max(least, Math.min(most, n));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Where a window goes, always inside the screen it is on now. */
function fit(box: Box | undefined, nth: number): Box {
  const [roomW, roomH] = [innerWidth - 2 * SIDE, innerHeight - TOP - DOCK];
  const w = clamp(box?.w ?? Math.min(1240, roomW * 0.86), Math.min(MIN.w, roomW), roomW);
  const h = clamp(box?.h ?? Math.min(820, roomH - 12), Math.min(MIN.h, roomH), roomH);
  const x = box?.x ?? (innerWidth - w) / 2 + (nth - 2) * STEP;
  const y = box?.y ?? TOP + 6 + nth * 6;
  return { w, h, x: clamp(x, REACH - w, innerWidth - REACH), y: clamp(y, TOP, Math.max(TOP, innerHeight - DOCK - 60)) };
}
const full = (): Box => ({ x: SIDE, y: TOP + 4, w: innerWidth - 2 * SIDE, h: innerHeight - TOP - DOCK - 4 });
const styleOf = ({ x, y, w, h }: Box): CSSProperties => ({ left: x, top: y, width: w, height: h });

interface Props {
  app: string;
  name: string;
  /** Its place in the dock, so windows don't all open on the same spot. */
  nth: number;
  /** Changes with the size of the screen. Without it, the window fills the page and can't be moved. */
  room: string;
  children: ReactNode;
}
export const Window = memo(function Window({ app, name, nth, room, children }: Props) {
  const win = useShell((s) => s.wins[app]);
  const box = useShell((s) => s.boxes[app]);
  const level = useShell((s) => s.stack.indexOf(app));
  const front = useShell((s) => s.stack.at(-1) === app);
  const el = useRef<HTMLElement>(null);
  const shown = room ? level >= 0 : front;
  const at = win?.big ? full() : fit(box, nth);
  useComeAndGo(el, app, shown, !!win);

  /** Follows the pointer without asking React, and keeps the result when you let go. */
  const follow = (e: PointerEvent, next: (dx: number, dy: number) => Box) => {
    const node = el.current!;
    const [x, y] = [e.clientX, e.clientY];
    let now: Box | undefined;
    const move = (m: globalThis.PointerEvent) => {
      const [dx, dy] = [m.clientX - x, m.clientY - y];
      if (!now && Math.hypot(dx, dy) < 3) return;
      now = next(dx, dy);
      node.classList.add('moving');
      // Only moving it needs no layout, so it stays smooth however much is inside.
      if (now.w === at.w && now.h === at.h) node.style.transform = `translate(${now.x - at.x}px, ${now.y - at.y}px)`;
      else Object.assign(node.style, Object.fromEntries(Object.entries(styleOf(now)).map(([k, v]) => [k, `${v}px`])));
    };
    const end = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      node.classList.remove('moving');
      if (now) flushSync(() => placeWindow(app, now!));
      node.style.transform = '';
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
  const onStrip = (e: PointerEvent | React.MouseEvent) => {
    const target = e.target as HTMLElement;
    return !!target.closest('.bar') && !target.closest('button, a, input, textarea, .menu, .seg, [contenteditable]');
  };
  const onDrag = (e: PointerEvent) => {
    if (!room || e.button !== 0 || !onStrip(e)) return;
    // A window that fills the screen comes loose under the pointer.
    const loose = win?.big ? { ...fit(box, nth), y: at.y } : at;
    const start = win?.big ? { ...loose, x: e.clientX - loose.w * ((e.clientX - at.x) / at.w) } : loose;
    follow(e, (dx, dy) => ({
      ...start,
      x: clamp(start.x + dx, REACH - start.w, innerWidth - REACH),
      y: clamp(start.y + dy, TOP, innerHeight - DOCK - 40),
    }));
  };
  const onPull = (edge: string) => (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    follow(e, (dx, dy) => {
      const w = edge.includes('e') ? at.w + dx : edge.includes('w') ? at.w - dx : at.w;
      const h = edge.includes('s') ? at.h + dy : edge.includes('n') ? at.h - dy : at.h;
      const next = { ...at, w: Math.max(MIN.w, w), h: clamp(h, MIN.h, edge.includes('n') ? at.y + at.h - TOP : innerHeight) };
      if (edge.includes('w')) next.x = at.x + at.w - next.w;
      if (edge.includes('n')) next.y = at.y + at.h - next.h;
      return next;
    });
  };

  return (
    <InApp value={app}>
      <section
        ref={el}
        className={cx('win', shown && 'shown', front && 'front', win?.big && 'big')}
        style={room ? { ...styleOf(at), zIndex: level + 1 } : undefined}
        aria-label={name}
        inert={!shown}
        onPointerDownCapture={() => raise(app)}
        onPointerDown={onDrag}
        onDoubleClick={(e) => room && onStrip(e) && zoom(app)}
      >
        {room && <Lights app={app} name={name} big={!!win?.big} />}
        <div className="pages">{children}</div>
        {room &&
          EDGES.map((edge) => (
            <i key={edge} className={cx('pull', ...[...edge].map((side) => `at-${side}`))} onPointerDown={onPull(edge)} />
          ))}
      </section>
    </InApp>
  );
});

const Lights = ({ app, name, big }: { app: string; name: string; big: boolean }) => (
  <div className="lights">
    <button type="button" aria-label={`Close ${name}`} title="Close" onClick={() => close(app)}>
      <Symbol name="x" size={9} weight={3.2} />
    </button>
    <button type="button" aria-label={`Minimise ${name}`} title="Minimise" onClick={() => minimise(app)}>
      <Symbol name="minus" size={9} weight={3.2} />
    </button>
    <button type="button" aria-label={`Zoom ${name}`} title={big ? 'Make smaller' : 'Fill the screen'} onClick={() => zoom(app)}>
      <Symbol name="plus" size={9} weight={3.2} />
    </button>
  </div>
);

/** Opening grows a window out of its tile, minimising sends it back there, and closing lets it fade where it is. */
function useComeAndGo(el: React.RefObject<HTMLElement | null>, app: string, shown: boolean, open: boolean) {
  const was = useRef(shown);
  useLayoutEffect(() => {
    if (was.current === shown) return;
    was.current = shown;
    const node = el.current!;
    const tile = document.querySelector(`.dock [data-app="${app}"]`)?.getBoundingClientRect();
    if (!tile || calm()) return;
    const at = node.getBoundingClientRect();
    const inTile = {
      transform: `translate(${tile.x + tile.width / 2 - at.x - at.width / 2}px, ${tile.y - at.y - at.height / 2}px) scale(0.06)`,
      opacity: 0,
      visibility: 'visible',
    };
    const inPlace = { transform: 'none', opacity: 1, visibility: 'visible' };
    if (shown) node.animate([inTile, { opacity: 1, offset: 0.4 }, inPlace], { duration: 340, easing: 'cubic-bezier(0.2, 0.85, 0.25, 1)' });
    else if (open)
      node.animate([inPlace, { opacity: 0.9, offset: 0.6 }, inTile], { duration: 300, easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)' });
    else node.animate([inPlace, { transform: 'scale(0.95)', opacity: 0, visibility: 'visible' }], { duration: 150, easing: 'ease-out' });
  }, [el, app, shown, open]);
}
