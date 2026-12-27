// Finds words on the board, and goes from one place to the next.
import { useState } from 'react';
import { pageText, useThings } from '../../data/board.ts';
import { useBasil } from '../../data/store.ts';
import { IconButton } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { boxesOf, camera, setDesk } from './desk.ts';

export function Find({ board }: { board: string }) {
  const { items, pages } = useThings(board);
  const tickets = useBasil((s) => s.tickets);
  const [words, setWords] = useState('');
  const [at, setAt] = useState(0);
  const wanted = words.trim().toLowerCase();
  const texts = [
    ...items.map((i) => ({
      id: i.id,
      text: i.kind === 'card' ? tickets.find((t) => t.id === i.t)?.title : i.kind === 'comment' ? '' : i.text,
    })),
    ...pages.map((p) => ({ id: p.id, text: `${p.title} ${pageText(p)}` })),
  ];
  const findIn = (w: string) => (w ? texts.filter((t) => t.text?.toLowerCase().includes(w)).map((t) => t.id) : []);
  const found = findIn(wanted);
  const show = (ids: string[], n: number) => {
    const id = ids.at(n % ids.length);
    if (!id) return;
    setAt((n + ids.length) % ids.length);
    setDesk({ chosen: [id] });
    camera().fit(boxesOf([id]), 1.2);
  };
  const close = () => setDesk({ finding: false });
  return (
    <div className="finder glass" role="search">
      <Symbol name="search" size={17} />
      <input
        autoFocus
        aria-label="Find on this board"
        placeholder="Find on this board"
        value={words}
        onChange={(e) => {
          setWords(e.target.value);
          show(findIn(e.target.value.trim().toLowerCase()), 0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') show(found, at + (e.shiftKey ? -1 : 1));
          if (e.key === 'Escape') close();
        }}
      />
      {wanted && <span className="mut">{found.length ? `${at + 1} of ${found.length}` : 'Nothing'}</span>}
      <IconButton icon="x" size={16} label="Close" onClick={close} />
    </div>
  );
}
