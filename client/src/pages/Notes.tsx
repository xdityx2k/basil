import { useState } from 'react';
import type { Note } from '../../../shared/model.ts';
import { get, put, useBasil } from '../data/store.ts';
import { now, when } from '../data/time.ts';
import { newId } from '../data/work.ts';
import { go, press } from '../nav.ts';
import { cx, IconButton } from '../parts/basics.tsx';
import { Symbol } from '../parts/icons.tsx';
import { isWide } from '../parts/wide.ts';
import { NoteEditor } from './NoteEditor.tsx';

const plainText = (n: Note) =>
  n.blocks
    .map((b) => b.x)
    .filter(Boolean)
    .join(' ');

export function makeNote(title = '') {
  const { me } = get();
  return put('mynotes', { id: newId('n'), title, blocks: [{ k: newId('b'), t: 'p', x: '' }], at: now(), up: now(), by: me, owner: me });
}

export function Notes({ id }: { id: string }) {
  const newestFirst = (a: Note, b: Note) => (a.up < b.up ? 1 : -1);
  const mine = useBasil((s) => s.mynotes).toSorted(newestFirst);
  const team = useBasil((s) => s.notes).toSorted(newestFirst);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = (n: Note) => `${n.title} ${plainText(n)}`.toLowerCase().includes(q);
  const groups = [
    { name: 'Only you', notes: mine.filter(matches) },
    { name: 'Team', notes: team.filter(matches) },
  ].filter((g) => g.notes.length);

  const opened = [...mine, ...team].find((n) => n.id === id);
  const current = opened ?? (isWide() ? groups[0]?.notes[0] : undefined);
  const write = () => {
    setQuery('');
    go(`notes/${makeNote().id}`);
  };
  return (
    <div className={cx('split', opened && 'open')}>
      <div className="side">
        <header className="bar">
          <h1>Notes</h1>
          <span className="grow" />
          <IconButton icon="edit" label="New note" onClick={write} />
        </header>
        <div className="find">
          <Symbol name="search" size={16} />
          <input placeholder="Search notes" aria-label="Search notes" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="scr">
          {groups.map((g) => (
            <section key={g.name}>
              <h3>{g.name}</h3>
              {g.notes.map((n) => (
                <button
                  type="button"
                  key={n.id}
                  className={cx('ni', current?.id === n.id && 'on')}
                  aria-current={current?.id === n.id}
                  {...press(() => go(`notes/${n.id}`))}
                >
                  <b>{n.title || 'New note'}</b>
                  <span className="mut one">
                    <time>{when(n.up)}</time> {plainText(n).slice(0, 80) || 'Nothing written yet'}
                  </span>
                </button>
              ))}
            </section>
          ))}
          {!groups.length && <p className="empty pad">{q ? 'No notes match.' : 'No notes yet.'}</p>}
        </div>
      </div>
      {current ? (
        <NoteEditor key={current.id} note={current} mine={mine.includes(current)} />
      ) : (
        <div className="pane mid">
          <button type="button" className="btn pri" onClick={write}>
            Write a note
          </button>
        </div>
      )}
    </div>
  );
}
