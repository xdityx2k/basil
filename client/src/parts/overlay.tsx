import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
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
      <div className={cx('sheet', className)} ref={box} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>,
    document.body,
  );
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
      {open && <div className={cx('menu', end && 'end', up && 'up')}>{children(() => setOpen(false))}</div>}
    </span>
  );
}
interface ItemProps {
  onClick?: () => void;
  on?: boolean;
  red?: boolean;
  disabled?: boolean;
  children: ReactNode;
}
export const MenuItem = ({ onClick, on, red, disabled, children }: ItemProps) => (
  <li>
    <button type="button" className={cx('mi', red && 'red')} aria-pressed={on} disabled={disabled} onClick={onClick}>
      {children}
      <span className="grow" />
      {on && <Symbol name="check" size={15} weight={2.2} />}
    </button>
  </li>
);
export const Dots = () => <b className="more">···</b>;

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
