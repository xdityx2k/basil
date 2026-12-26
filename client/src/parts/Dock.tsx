import { horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { close, minimise, openApp, useShell } from '../windows.ts';
import { cx } from './basics.tsx';
import { Icon } from './icons.tsx';
import { MenuItem } from './overlay.tsx';
import { Badge, HOW_TO_MOVE, Sortable, SortableTile, useCount, useTiles } from './tiles.tsx';

const SIZE = 54;
/** How much larger the tile under the pointer gets, and how far to the sides its neighbours join in. */
const MOST = 0.46;
const REACH = 165;
/** How long the tiles take to follow, in milliseconds. */
const RISE = 75;
const FOLLOW = 38;

/** Tiles swell towards the pointer and make room for each other, like the dock on a Mac. Only transforms change, once a frame,
    so the browser never has to lay out or redraw anything. */
function useWave(dock: RefObject<HTMLElement | null>, still: boolean, order: string) {
  useEffect(() => {
    const el = dock.current!;
    if (still || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const shelf = el.querySelector<HTMLElement>('.shelf')!;
    const tiles = [...el.querySelectorAll<HTMLElement>('.app')];
    const tips = [...el.querySelectorAll<HTMLElement>('.tip')];
    const parts = [shelf, ...tiles, ...tips];
    let centres: number[] = [];
    let width = 0;
    let [amount, x, target, over] = [0, 0, 0, false];
    let [frame, last] = [0, 0];

    const draw = (time: number) => {
      const passed = Math.min(40, time - last);
      last = time;
      const towards = (from: number, to: number, pace: number) => from + (to - from) * (1 - Math.exp(-passed / pace));
      amount = towards(amount, over ? 1 : 0, RISE);
      x = towards(x, target, FOLLOW);
      const grown = centres.map((c) => {
        const near = Math.max(0, 1 - Math.abs(x - c) / REACH);
        return SIZE * MOST * amount * (1 - Math.cos(Math.PI * near)) * 0.5;
      });
      // Whatever is under the pointer stays there: tiles before it move back, tiles after it move on.
      const before = centres.reduce((sum, c, i) => sum + grown[i]! * Math.min(1, Math.max(0, (x - c) / SIZE + 0.5)), 0);
      let sum = -before;
      tiles.forEach((tile, i) => {
        const [more, along] = [grown[i]!, sum + grown[i]! / 2];
        tile.style.transform = `translateX(${along}px) scale(${1 + more / SIZE})`;
        tips[i]!.style.transform = `translate(calc(${along}px - 50%), ${-more}px)`;
        sum += more;
      });
      shelf.style.transform = `translateX(${-before}px) scaleX(${1 + (before + sum) / width})`;
      const resting = !over && amount < 0.004;
      frame = resting || (over && amount > 0.996 && Math.abs(x - target) < 0.1) ? 0 : requestAnimationFrame(draw);
      if (resting) settle();
    };
    const settle = () => {
      amount = 0;
      parts.forEach((p) => p.removeAttribute('style'));
      el.classList.remove('awake');
    };
    const wake = () => {
      if (frame) return;
      last = performance.now();
      el.classList.add('awake');
      frame = requestAnimationFrame(draw);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const left = el.getBoundingClientRect().left;
      if (!over) {
        centres = tiles.map((t) => {
          const place = t.parentElement!;
          return place.offsetLeft + place.offsetWidth / 2;
        });
        width = el.offsetWidth;
        if (!amount) x = e.clientX - left;
      }
      over = true;
      target = e.clientX - left;
      wake();
    };
    const onLeave = () => {
      over = false;
      wake();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      cancelAnimationFrame(frame);
      settle();
    };
  }, [dock, still, order]);
}

/** What a right click on an open app offers. */
function TileMenu({ app, onDone }: { app: string; onDone: () => void }) {
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    menu.current!.querySelector('button')!.focus();
    const away = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && onDone();
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onDone]);
  const act = (f: (app: string) => void) => () => {
    f(app);
    onDone();
  };
  return (
    <div className="menu up tile-menu" ref={menu} onKeyDown={(e) => e.key === 'Escape' && onDone()}>
      <ul>
        <MenuItem onClick={act(openApp)}>Show</MenuItem>
        <MenuItem onClick={act(minimise)}>Minimise</MenuItem>
        <MenuItem onClick={act(close)}>Close</MenuItem>
      </ul>
    </div>
  );
}

export function Dock({ on }: { on: string }) {
  const { tiles, move } = useTiles();
  const count = useCount();
  const wins = useShell((s) => s.wins);
  const [dragging, setDragging] = useState(false);
  const [asked, setAsked] = useState('');
  const dock = useRef<HTMLElement>(null);
  useWave(dock, dragging, tiles.map((t) => t.id).join());
  return (
    <nav ref={dock} className={cx('dock', dragging && 'dragging')} aria-label="Main">
      <i className="shelf" />
      <ul>
        <Sortable tiles={tiles} move={move} onDragging={setDragging} strategy={horizontalListSortingStrategy}>
          {tiles.map((t, i) => (
            <SortableTile key={t.id} id={t.id} onMove={(step) => move(t.id, i + step)}>
              <button
                type="button"
                className={cx('app', wins[t.id] && 'running')}
                data-app={t.id}
                aria-label={count(t.id) ? `${t.name}, ${count(t.id)} new` : t.name}
                aria-current={on === t.id ? 'page' : undefined}
                aria-description={HOW_TO_MOVE}
                onClick={() => openApp(t.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (wins[t.id]) setAsked(t.id);
                }}
              >
                <Icon name={t.icon} size={SIZE} />
                <Badge n={count(t.id)} />
                <i className="dot-on" />
              </button>
              <span className="tip" aria-hidden="true">
                {t.name}
              </span>
              {asked === t.id && <TileMenu app={t.id} onDone={() => setAsked('')} />}
            </SortableTile>
          ))}
        </Sortable>
      </ul>
    </nav>
  );
}
