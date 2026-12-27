// The edge of a panel or a column, which you can drag to make it wider or narrower.
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { saveWidth, useWidth, WIDTHS, type WidthId } from '../data/look.ts';

const STEP = 16;

/** Goes into the panel it changes: at its end, or at its start when the panel is on the right. */
interface Props {
  of: WidthId;
  at?: 'start' | 'end';
  label: string;
  /** How many of the same width lie before this edge, itself included: they all change, so it moves that much faster. */
  nth?: number;
}
export function Divider({ of, at = 'end', label, nth = 1 }: Props) {
  const { least, most, usual } = WIDTHS[of];
  const width = useWidth(of);
  const drag = useRef<{ x: number; from: number; to: number; frame: number } | null>(null);
  const fit = (w: number) => Math.round(Math.max(least, Math.min(most, w)));
  /** While you drag only what holds the panel is measured again, not the whole page. */
  const show = (el: HTMLElement, w: number | null) => {
    const holder = el.parentElement!.parentElement!;
    if (w === null) holder.style.removeProperty(`--w-${of}`);
    else holder.style.setProperty(`--w-${of}`, `${w}px`);
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const from = e.currentTarget.parentElement!.getBoundingClientRect().width;
    drag.current = { x: e.clientX, from, to: from, frame: 0 };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const el = e.currentTarget;
    d.to = fit(d.from + ((e.clientX - d.x) * (at === 'end' ? 1 : -1)) / nth);
    d.frame ||= requestAnimationFrame(() => {
      d.frame = 0;
      if (drag.current === d) show(el, d.to);
    });
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    cancelAnimationFrame(d.frame);
    if (d.to !== d.from) saveWidth(of, d.to);
    show(e.currentTarget, null);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!way) return;
    e.preventDefault();
    const from = e.currentTarget.parentElement!.getBoundingClientRect().width;
    saveWidth(of, fit(from + STEP * way * (at === 'end' ? 1 : -1)));
  };
  return (
    <div
      className={`divider ${at}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={`Width of ${label}`}
      aria-valuenow={width || undefined}
      aria-valuemin={least}
      aria-valuemax={most}
      tabIndex={0}
      title="Drag to change the width. Double click to put it back."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => saveWidth(of, usual)}
      onKeyDown={onKeyDown}
    />
  );
}
