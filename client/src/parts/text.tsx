import { useLayoutEffect, useRef, useState, type RefObject, type TextareaHTMLAttributes } from 'react';
import { cx } from './basics.tsx';

// Browsers that can size a text box to its text do it themselves (see "textarea" in styles/base.css). Others are measured here.
const measured = !CSS.supports('field-sizing', 'content');

export function useGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string) {
  useLayoutEffect(() => {
    if (!measured) return;
    const el = ref.current!;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [ref, value]);
}

/** A plain text area that is always as tall as its text. */
export function GrowingText({ value, ...rest }: { value: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useGrow(ref, value);
  return <textarea ref={ref} rows={1} value={value} {...rest} />;
}

interface EditProps {
  value?: string;
  onSave: (v: string) => void;
  label: string;
  className?: string;
  placeholder?: string;
  multiline?: boolean;
}
/** Text that saves when you leave it. What you are typing is never replaced by someone else's change. */
export function Editable({ value = '', onSave, label, className, placeholder, multiline }: EditProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <GrowingText
      className={cx('edit', className)}
      aria-label={label}
      placeholder={placeholder}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        const enter = e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey);
        if (enter) e.preventDefault();
        if (e.key === 'Escape') e.stopPropagation();
        if (enter || e.key === 'Escape') e.currentTarget.blur();
      }}
      onBlur={() => {
        const next = draft?.trim() ?? value;
        if (next !== value && (next || multiline)) onSave(next);
        setDraft(null);
      }}
    />
  );
}
