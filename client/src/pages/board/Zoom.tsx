// Where you are on the board: a small map you can drag, and how far you are zoomed in.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { redo, undo } from '../../data/board.ts';
import { cx, IconButton } from '../../parts/basics.tsx';
import { around } from './camera.ts';
import { boxes, cameraOf } from './desk.ts';
import { Sketch } from './Sketch.tsx';

const MAP = { w: 190, h: 120 };

export function Zoom({ board, mayChange }: { board: string; mayChange: boolean }) {
  const camera = cameraOf(board);
  const [zoom, setZoom] = useState(camera.zoom);
  const [mapped, setMapped] = useState(false);
  useEffect(() => {
    const show = () => setZoom(camera.zoom);
    show();
    return camera.follow(show);
  }, [camera]);
  return (
    <div className="corner-b">
      {mapped && <Map board={board} />}
      <div className="tray zoom">
        {mayChange && (
          <>
            <IconButton icon="undo" label="Undo" onClick={undo} />
            <IconButton icon="undo" label="Redo" className="flip" onClick={redo} />
            <i />
          </>
        )}
        <IconButton icon="compare" label="Map" className={cx(mapped && 'on')} aria-pressed={mapped} onClick={() => setMapped(!mapped)} />
        <IconButton icon="minus" label="Zoom out" onClick={() => camera.zoomTo(1 / 1.35)} />
        <button type="button" className="pct" title="Show everything" onClick={() => camera.fit(boxes())}>
          {Math.round(zoom * 100)}%
        </button>
        <IconButton icon="plus" label="Zoom in" onClick={() => camera.zoomTo(1.35)} />
      </div>
    </div>
  );
}

function Map({ board }: { board: string }) {
  const camera = cameraOf(board);
  const [, redraw] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let frame = 0;
    const stop = camera.follow(() => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        redraw((n) => n + 1);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, [camera]);
  const seen = camera.seen;
  const all = around([...boxes(), seen]);
  const scale = Math.max(all.w / MAP.w, all.h / MAP.h) * 1.08;
  const view = { x: all.x + all.w / 2 - (MAP.w * scale) / 2, y: all.y + all.h / 2 - (MAP.h * scale) / 2 };
  const goThere = (e: PointerEvent) => {
    if (!e.buttons) return;
    const at = svg.current!.getBoundingClientRect();
    camera.goTo({ x: view.x + (e.clientX - at.left) * scale, y: view.y + (e.clientY - at.top) * scale, zoom: camera.zoom }, false);
  };
  return (
    <svg
      ref={svg}
      className="tray map"
      width={MAP.w}
      height={MAP.h}
      viewBox={`${view.x} ${view.y} ${MAP.w * scale} ${MAP.h * scale}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        goThere(e);
      }}
      onPointerMove={goThere}
    >
      <Sketch board={board} />
      <rect className="seen" x={seen.x} y={seen.y} width={seen.w} height={seen.h} rx={6 * scale} strokeWidth={1.6 * scale} />
    </svg>
  );
}
