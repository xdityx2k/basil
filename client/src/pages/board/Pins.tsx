// Comments pinned to places on the board. Each is a thread with replies and reactions, and can be ticked off when it is dealt with.
import { useLayoutEffect, useRef } from 'react';
import type { Item } from '../../../../shared/model.ts';
import { change, undo } from '../../data/board.ts';
import { usePerson } from '../../data/people.ts';
import { useBasil } from '../../data/store.ts';
import { longDay, when } from '../../data/time.ts';
import { toast } from '../../nav.ts';
import { Avatar, cx, IconButton } from '../../parts/basics.tsx';
import { Composer } from '../../thread/Composer.tsx';
import { QuickReactions, Reactions } from '../../thread/Reactions.tsx';
import type { Spot } from './camera.ts';
import { add, remove } from './commands.ts';
import { camera, desk, hold, setDesk, useDesk, type Rights } from './desk.ts';

const EDGE = 14;
const isSpot = (talk: string | Spot | null): talk is Spot => !!talk && typeof talk === 'object';
const say = (text: string, at: Spot, re?: string) =>
  add({ kind: 'comment', text, x: Math.round(at.x), y: Math.round(at.y), w: 0, h: 0, ...(re && { re }) });

export function Pins({ items, may }: { items: Item[]; may: Rights }) {
  const { talk, comments } = useDesk();
  const layer = useRef<HTMLDivElement>(null);
  const all = items.filter((i) => i.kind === 'comment');
  const pins = all.filter((i) => !i.re && (!i.done || i.id === talk));
  const open = pins.find((i) => i.id === talk);
  const at = isSpot(talk) ? talk : open;
  useLayoutEffect(() => {
    const follow = () => {
      const { clientWidth, clientHeight } = layer.current?.parentElement ?? document.body;
      for (const el of (layer.current?.children ?? []) as HTMLCollectionOf<HTMLElement>) {
        const spot = camera().toSurface({ x: Number(el.dataset.x), y: Number(el.dataset.y) });
        const box = el.classList.contains('talk') ? el.firstElementChild! : null;
        // The conversation stays on screen as long as its pin does.
        if (box) {
          spot.x = Math.min(spot.x, clientWidth - box.clientWidth - EDGE);
          spot.y = Math.min(spot.y, clientHeight - box.clientHeight - 2 * EDGE);
        }
        el.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
      }
    };
    follow();
    const stop = camera().follow(follow);
    // A conversation grows while you write in it.
    const grown = new ResizeObserver(follow);
    const box = layer.current?.querySelector('.talk > *');
    if (box) grown.observe(box);
    return () => {
      stop();
      grown.disconnect();
    };
  });
  if (!comments && !at) return null;
  return (
    <div ref={layer} className="pins">
      {pins.map((p) => {
        const answers = all.filter((i) => i.re === p.id);
        return (
          <button
            type="button"
            key={p.id}
            data-x={p.x}
            data-y={p.y}
            className={cx('own talk-pin', p.id === talk && 'on')}
            aria-label={`Comment: ${p.text}`}
            onClick={() => setDesk({ talk: p.id === talk ? null : p.id })}
          >
            <Avatar who={p.by ?? ''} size={26} />
            {answers.length > 0 && <b>{answers.length + 1}</b>}
          </button>
        );
      })}
      {at && (
        <div key={open?.id ?? 'new'} data-x={at.x} data-y={at.y} className="own talk">
          <div className="glass">
            {open ? <Thread start={open} answers={all.filter((i) => i.re === open.id)} may={may} /> : <NewComment at={at} />}
          </div>
        </div>
      )}
    </div>
  );
}
function NewComment({ at }: { at: Spot }) {
  const start = (text: string) => {
    const made = say(text, at);
    hold('select');
    setDesk({ talk: made.id });
  };
  return <Composer autoFocus placeholder="Say something about this spot" onSend={start} />;
}
function Thread({ start, answers, may }: { start: Item; answers: Item[]; may: Rights }) {
  const { me } = useBasil();
  const settle = () => {
    change([{ board: desk().board, id: start.id, from: start, to: { ...start, done: !start.done } }]);
    setDesk({ talk: null });
    toast(start.done ? 'Opened again' : 'Comment resolved', 'Undo', undo);
  };
  return (
    <>
      <div className="row tight">
        <b className="grow">{start.done ? 'Resolved' : 'Comment'}</b>
        {(may.change || start.by === me) && <IconButton icon="check" label={start.done ? 'Open again' : 'Resolve'} onClick={settle} />}
        {start.by === me && <IconButton icon="trash" size={16} label="Delete" onClick={() => remove([start.id])} />}
        <IconButton icon="x" size={16} label="Close" onClick={() => setDesk({ talk: null })} />
      </div>
      <div className="said scr">
        {[start, ...answers.toSorted((a, b) => (a.at < b.at ? -1 : 1))].map((i) => (
          <Said key={i.id} item={i} />
        ))}
      </div>
      {may.talk && <Composer autoFocus placeholder="Reply" onSend={(text) => say(text, start, start.id)} />}
    </>
  );
}
function Said({ item: i }: { item: Item }) {
  const { name, first } = usePerson()(i.by ?? '');
  return (
    <article className="msg">
      <Avatar who={i.by ?? ''} size={24} />
      <div className="msg-in">
        <header>
          <b title={name}>{first}</b>
          <time className="mut" title={longDay(i.at)}>
            {when(i.at)}
          </time>
        </header>
        <p>{i.text}</p>
        <Reactions on={i.id} />
      </div>
      <div className="acts">
        <QuickReactions on={i.id} />
      </div>
    </article>
  );
}
