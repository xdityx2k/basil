import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useUi } from '../nav.ts';
import { cx } from './basics.tsx';
import { Symbol } from './icons.tsx';

/** A dialog over the page. Focus stays inside, and goes back to where it was. */
export function Sheet({
  label,
  className,
  glass,
  onClose,
  children,
}: {
  label: string;
  className?: string;
  /** See-through, for the two that open over your work: Search and New. */
  glass?: boolean;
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
    <div className={cx('veil', glass && 'clear')} onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={onKeyDown}>
      <div className={cx('sheet', glass && 'glass', className)} ref={box} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Slides a menu up or down just enough to stay inside the window it opened in, also when it grows. */
function useKeepInside(open: boolean) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = menu.current;
    if (!open || !el) return;
    const gap = 10;
    const fit = () => {
      if (!el.offsetParent) return; // Its screen is out of sight.
      el.style.translate = '';
      const edge = (el.closest('.win') ?? document.documentElement).getBoundingClientRect();
      const top = el.offsetParent.getBoundingClientRect().top + el.offsetTop;
      const over = Math.max(0, top + el.offsetHeight - Math.min(edge.bottom, innerHeight) + gap);
      const shift = Math.max(-over, edge.top + gap - top);
      if (over) el.style.translate = `0 ${Math.min(0, shift)}px`;
    };
    fit();
    const grown = new ResizeObserver(fit);
    grown.observe(el);
    return () => grown.disconnect();
  }, [open]);
  return menu;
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
  const box = useRef<HTMLSpanElement>(null);
  const menu = useKeepInside(open);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(false);
  };
  return (
    <span className="menu-wrap" ref={box} onKeyDown={onKeyDown}>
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
        <div className={cx('menu', end && 'end', up && 'up')} ref={menu}>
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
    <div className="toast" role="status" key={toast.key}>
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
