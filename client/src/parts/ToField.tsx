// "To:", as in a mail app: type a few letters of a name, press Return, and go on to the next person.
import { useState, type KeyboardEvent } from 'react';
import { teamOf, type Who } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { useBasil } from '../data/store.ts';
import { Avatar, cx } from './basics.tsx';

export function ToField({ value, onChange, focus }: { value: Who[]; onChange: (to: Who[]) => void; focus?: boolean }) {
  const me = useBasil((s) => s.me);
  const people = useBasil((s) => s.people);
  const person = usePerson();
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(!!focus);
  const [at, setAt] = useState(0);
  const q = typed.trim().toLowerCase();
  const found = people.filter((p) => !p.off && p.id !== me && !value.includes(p.id) && person(p.id).name.toLowerCase().includes(q));
  const add = (id: Who) => {
    onChange([...value, id]);
    setTyped('');
    setAt(0);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && found.length) setAt((at + step + found.length) % found.length);
    else if (e.key === 'Enter' && found[at] && (q || !value.length)) add(found[at].id);
    else if (e.key === 'Backspace' && !typed && value.length) return onChange(value.slice(0, -1));
    else return;
    e.preventDefault();
  };
  return (
    <div className="tofield">
      <span className="mut">To</span>
      <div>
        {value.map((id) => (
          <button
            type="button"
            key={id}
            className="token"
            aria-label={`Remove ${person(id).name}`}
            onClick={() => onChange(value.filter((x) => x !== id))}
          >
            <Avatar who={id} size={20} />
            {person(id).name}
          </button>
        ))}
        <input
          role="combobox"
          aria-label="To"
          aria-expanded={open && found.length > 0}
          aria-controls="to-people"
          data-first={focus || undefined}
          placeholder={value.length ? '' : 'Name'}
          value={typed}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setTyped(e.target.value);
            setAt(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {open && found.length > 0 && (
        <ul className="menu to-people" id="to-people" role="listbox">
          {found.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === at}>
              {/* Before the text box loses focus, which would close this list. */}
              <button
                type="button"
                tabIndex={-1}
                className={cx('mi', i === at && 'on')}
                onPointerDown={(e) => (e.preventDefault(), add(p.id))}
              >
                <Avatar who={p.id} size={24} />
                <span className="grow one">{person(p.id).name}</span>
                <span className="mut">{teamOf(p.team).name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
