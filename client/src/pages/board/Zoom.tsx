// Where you are on the board: a map of everything on it, how far you are zoomed in, and the way back when you are lost.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { redo, undo, useThings } from '../../data/board.ts';
import { cx, IconButton, plural } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { around, type Box } from './camera.ts';
import { boxes, cameraOf, setDesk, useDesk } from './desk.ts';
import { Sketch } from './Sketch.tsx';

export function Zoom({ board, mayChange }: { board: string; mayChange: boolean }) {
  const camera = cameraOf(board);
  const map = useDesk((s) => s.map);
  const percent = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const show = () => void (percent.current!.textContent = `${Math.round(camera.zoom * 100)}%`);
    show();
    return camera.follow(show);
  }, [camera]);
  return (
    <div className="corner-b">
      {map && <Map board={board} />}
      <div className="tray zoom">
        {mayChange && (
          <>
            <IconButton icon="undo" label="Undo" onClick={undo} />
            <IconButton icon="undo" label="Redo" className="flip" onClick={redo} />
            <i />
          </>
        )}
        <IconButton icon="map" label="Map (M)" className={cx(map && 'on')} aria-pressed={map} onClick={() => setDesk({ map: !map })} />
        <IconButton icon="target" label="Show everything (Option 1)" onClick={() => camera.fit(boxes())} />
        <i />
        <IconButton icon="minus" label="Zoom out" onClick={() => camera.zoomTo(camera.zoom / 1.35)} />
        <button type="button" className="pct" ref={percent} title="Zoom to 100%" onClick={() => camera.zoomTo(1)} />
        <IconButton icon="plus" label="Zoom in" onClick={() => camera.zoomTo(camera.zoom * 1.35)} />
        <i />
        <IconButton icon="keys" label="Shortcuts (?)" onClick={() => setDesk({ help: true })} />
      </div>
    </div>
  );
}

const MAP = 208;
/** The whole sheet, small. The blue frame is what you are looking at, and you can drag it. */
function Map({ board }: { board: string }) {
  const camera = cameraOf(board);
  const svg = useRef<SVGSVGElement>(null);
  const frame = useRef<SVGRectElement>(null);
  const { items, pages } = useThings(board);
  const [sheet, setSheet] = useState(camera.sheet);
  useEffect(() => setSheet(camera.sheet), [camera, items, pages]);
  useEffect(() => {
    const show = () => {
      const { x, y, w, h } = camera.seen;
      // Only what lies on the sheet.
      const [left, top] = [Math.max(x, sheet.x), Math.max(y, sheet.y)];
      const [right, bottom] = [Math.min(x + w, sheet.x + sheet.w), Math.min(y + h, sheet.y + sheet.h)];
      const at = { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
      for (const [name, value] of Object.entries(at)) frame.current!.setAttribute(name, String(value));
    };
    show();
    return camera.follow(show);
  }, [camera, sheet]);
  const goThere = (e: PointerEvent) => {
    if (!e.buttons) return;
    const at = svg.current!.getBoundingClientRect();
    const scale = sheet.w / at.width;
    camera.goTo({ x: sheet.x + (e.clientX - at.left) * scale, y: sheet.y + (e.clientY - at.top) * scale, zoom: camera.zoom }, false);
  };
  const line = (sheet.w / MAP) * 1.6;
  return (
    <svg
      ref={svg}
      className="tray map"
      width={MAP}
      height={Math.round((MAP * sheet.h) / sheet.w)}
      viewBox={`${sheet.x} ${sheet.y} ${sheet.w} ${sheet.h}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        goThere(e);
      }}
      onPointerMove={goThere}
    >
      <Sketch board={board} />
      <rect ref={frame} className="seen" rx={line * 2} strokeWidth={line} />
    </svg>
  );
}

/** Appears when nothing on the board is in view. It points to where everything is, and takes you there. */
export function WayBack({ board }: { board: string }) {
  const camera = cameraOf(board);
  const { items, pages } = useThings(board);
  const arrow = useRef<HTMLElement>(null);
  const [lost, setLost] = useState(false);
  const count = items.filter((i) => i.kind !== 'comment').length + pages.length;
  useEffect(() => {
    let all: Box[] = [];
    let frame = 0;
    const look = () => {
      frame = 0;
      const isLost = all.length > 0 && !all.some(camera.sees);
      setLost(isLost);
      if (!isLost || !arrow.current) return;
      const [whole, { x, y }] = [around(all), camera.view];
      const angle = Math.atan2(whole.y + whole.h / 2 - y, whole.x + whole.w / 2 - x);
      arrow.current.style.rotate = `${angle}rad`;
    };
    // Measured once things are in their place, and again only when something changes.
    const measured = requestAnimationFrame(() => {
      all = boxes();
      look();
    });
    const stop = camera.follow(() => (frame ||= requestAnimationFrame(look)));
    return () => {
      cancelAnimationFrame(measured);
      cancelAnimationFrame(frame);
      stop();
    };
  }, [camera, items, pages, lost]);
  if (!lost) return null;
  return (
    <button type="button" className="way-back glass" onClick={() => camera.fit(boxes())}>
      <i ref={arrow}>
        <Symbol name="right" size={17} weight={2} />
      </i>
      Back to your work
      <span className="mut">{plural(count, 'thing')} this way</span>
    </button>
  );
}
