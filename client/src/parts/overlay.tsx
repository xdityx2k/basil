import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useUi } from '../nav.ts';
import { cx } from './basics.tsx';
import { Symbol } from './icons.tsx';

/** A dialog over the page. Focus stays inside, and goes back to where it was. */
export function Sheet({
  label,
  className,
  onClose,
  children,
}: {
  label: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first =
      box.current!.querySelector<HTMLElement>('[data-first]') ?? box.current!.querySelector<HTMLElement>('input, textarea, button');
    first?.focus();
    return () => before?.focus?.();
  }, []);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
    if (e.key !== 'Tab') return;
    const all = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, select, a[href]')].filter(
      (x) => x.offsetParent,
    );
    const [first, last] = [all[0], all.at(-1)];
    if (document.activeElement === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
  };
  return createPortal(
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={onKeyDown}>
      <div className={cx('sheet glass', className)} ref={box} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const GAP = 6;
const EDGE = 8;
/** Opens a menu above everything else on the page, next to its button and always whole: no panel can cut it off. */
function useBeside(open: boolean, { end, up }: { end?: boolean; up?: boolean }) {
  const wrap = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = menu.current;
    if (!open || !el) return;
    el.showPopover();
    const place = () => {
      const button = wrap.current!.getBoundingClientRect();
      const [wide, high] = [document.documentElement.clientWidth, innerHeight];
      el.style.setProperty('--button', `${button.width}px`);
      el.style.maxHeight = '';
      const [w, h] = [el.offsetWidth, el.offsetHeight];
      const [above, below] = [button.top - GAP - EDGE, high - button.bottom - GAP - EDGE];
      const goesUp = up ? h <= above || above > below : h > below && above > below;
      const room = Math.max(goesUp ? above : below, Math.min(h, 160));
      const top = goesUp ? button.top - GAP - Math.min(h, room) : button.bottom + GAP;
      const left = end ? button.right - w : button.left;
      const x = Math.max(EDGE, Math.min(wide - w - EDGE, left));
      el.style.maxHeight = `${room}px`;
      el.style.left = `${x}px`;
      el.style.top = `${Math.max(EDGE, Math.min(high - EDGE - Math.min(h, room), top))}px`;
      el.style.transformOrigin = `${button.left + button.width / 2 - x}px ${goesUp ? '100%' : '0'}`;
    };
    place();
    const grown = new ResizeObserver(place);
    grown.observe(el);
    grown.observe(wrap.current!);
    // A list can move under it, and take the button along.
    const moved = (e: Event) => !el.contains(e.target as Node) && place();
    addEventListener('scroll', moved, { capture: true, passive: true });
    addEventListener('resize', place);
    return () => {
      grown.disconnect();
      removeEventListener('scroll', moved, { capture: true });
      removeEventListener('resize', place);
    };
  }, [open, end, up]);
  return { wrap, menu };
}

/** A menu that closes when you click away or press Escape. */
export function Menu({
  button,
  label,
  className = 'chip',
  end,
  up,
  disabled,
  children,
}: {
  button: ReactNode;
  label?: string;
  className?: string;
  end?: boolean;
  up?: boolean;
  disabled?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { wrap, menu } = useBeside(open, { end, up });
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(false);
  };
  return (
    <span className="menu-wrap" ref={wrap} onKeyDown={onKeyDown}>
      <button
        type="button"
        className={className}
        aria-label={label}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {button}
      </button>
      {open && (
        <div className="menu" popover="manual" ref={menu}>
          {children(() => setOpen(false))}
        </div>
      )}
    </span>
  );
}
interface ItemProps {
  onClick?: () => void;
  on?: boolean;
  red?: boolean;
  disabled?: boolean;
  children: ReactNode;
  /** Belongs to the one above it. */
  nested?: boolean;
}
export const MenuItem = ({ onClick, on, red, nested, disabled, children }: ItemProps) => (
  <li>
    <button type="button" className={cx('mi', red && 'red', nested && 'nested')} aria-pressed={on} disabled={disabled} onClick={onClick}>
      {children}
      <span className="grow" />
      {on && <Symbol name="check" size={15} weight={2.2} />}
    </button>
  </li>
);
export const Dots = () => <Symbol name="more" />;

export function Toast() {
  const toast = useUi((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useUi.setState({ toast: null }), toast.action ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  return (
    <div className="toast glass" role="status" key={toast.key}>
      <span>{toast.text}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            useUi.setState({ toast: null });
            toast.run?.();
          }}
        >
          {toast.action}
        </button>
      )}
    </div>
  );
}
