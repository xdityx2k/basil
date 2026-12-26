// What you can do with anything in the inbox.
import type { ReactNode } from 'react';
import { archive, bringBack, star, unread, type Thread } from '../../data/inbox.ts';
import { go, toast } from '../../nav.ts';
import { Corner, cx, IconButton } from '../../parts/basics.tsx';

export function putAway(t: Thread) {
  if (t.archived) return bringBack(t.id);
  archive(t.id);
  toast('Archived', 'Undo', () => bringBack(t.id));
}

export function ThreadBar({ thread: t, title, children }: { thread: Thread; title: string; children?: ReactNode }) {
  const leave = (then: () => void) => () => {
    then();
    go('inbox');
  };
  return (
    <header className="bar">
      <IconButton icon="back" label="Back to the list" className="only-s" onClick={() => go('inbox')} />
      <div className="t">
        <h1 className="one">{title}</h1>
      </div>
      <span className="grow" />
      {children}
      <IconButton icon="star" label={t.star ? 'Remove star' : 'Star'} className={cx(t.star && 'starred')} onClick={() => star(t)} />
      {!t.message?.made && (
        <>
          <IconButton icon="eye" label="Mark as unread" onClick={leave(() => unread(t))} />
          <IconButton icon="archive" label={t.archived ? 'Move to inbox' : 'Archive (E)'} onClick={leave(() => putAway(t))} />
        </>
      )}
      <Corner />
    </header>
  );
}
