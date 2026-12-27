// What you can pick up, at the left of the board. What a tool can be set to opens beside it.
import { useDeferredValue, useRef, useState, type ReactNode } from 'react';
import { BRUSHES } from '../../../../shared/model.ts';
import { makePage, PAGE_SIZE, PAPERS } from '../../data/board.ts';
import { useBasil, useLevel } from '../../data/store.ts';
import { statusOf } from '../../data/work.ts';
import { go } from '../../nav.ts';
import { cx, Ring } from '../../parts/basics.tsx';
import { FileInput } from '../../parts/FileInput.tsx';
import { Symbol, type SymbolName } from '../../parts/icons.tsx';
import { add } from './commands.ts';
import { choose, FILLS, FRAME_SIZES, hold, NOTE_SIZES, PENS, roomFor, setDesk, THICK, useDesk, type Rights, type Tool } from './desk.ts';
import { addPicture } from './input.ts';
import { Choices, ROUTE_CHOICES, SHAPE_CHOICES, Swatches, Thicknesses } from './Picked.tsx';
import { StickerArt, StickerTray } from './stickers.tsx';

/** What the button of a tool looks like, if not just a symbol. */
function useFaces(): Partial<Record<Tool, ReactNode>> {
  const { paper, sticker, brush, brushes } = useDesk();
  return {
    note: <span className="mini-note" style={{ background: PAPERS[paper] }} />,
    sticker: <StickerArt id={sticker} />,
    pen: (
      <>
        <Symbol name={brush} size={21} />
        <i className="ink-tip" style={{ background: PENS[brushes[brush].c] }} />
      </>
    ),
  };
}

export function Tools({ board, may }: { board: string; may: Rights }) {
  const tool = useDesk((s) => s.tool);
  const faces = useFaces();
  const file = useRef<HTMLInputElement>(null);
  const button = (id: Tool, name: string, key: string, icon?: SymbolName) => (
    <button
      type="button"
      className={cx('tool', tool === id && 'on')}
      aria-label={name}
      aria-pressed={tool === id}
      data-tip={name}
      data-key={key}
      onClick={() => hold(id)}
    >
      {faces[id] ?? <Symbol name={icon!} size={21} />}
    </button>
  );
  return (
    <div className="tools">
      <div className="tray upright" role="toolbar" aria-label="Tools" aria-orientation="vertical">
        {button('select', 'Select', 'V', 'cursor')}
        {button('hand', 'Move around', 'H', 'hand')}
        {may.change && (
          <>
            <i />
            {button('note', 'Post-it', 'N')}
            {button('text', 'Text', 'T', 'text')}
            {button('shape', 'Shapes', 'S', 'shapes')}
            {button('line', 'Line or arrow', 'L', 'connector')}
            {button('pen', 'Pens', 'P')}
            {button('eraser', 'Eraser', 'E', 'eraser')}
            {button('sticker', 'Stickers and emoji', 'K')}
            {button('section', 'Frame', 'F', 'section')}
          </>
        )}
        {may.talk && button('comment', 'Comment', 'C', 'chat')}
        {may.change && (
          <>
            <i />
            {button('card', 'Ticket card', 'D', 'ticket')}
            <button type="button" className="tool" aria-label="Picture" data-tip="Picture" onClick={() => file.current!.click()}>
              <Symbol name="picture" size={21} />
            </button>
            <button
              type="button"
              className="tool"
              aria-label="Page"
              data-tip="Page, for longer notes"
              onClick={() => go(`notes/${makePage(board, roomFor(PAGE_SIZE)).id}`)}
            >
              <Symbol name="page" size={21} />
            </button>
          </>
        )}
      </div>
      {may.change && <Settings key={tool} tool={tool} />}
      <FileInput ref={file} onPick={addPicture} />
    </div>
  );
}

const SIZE_NAMES = { s: 'S', m: 'M', l: 'L', xl: 'XL' };
function Settings({ tool }: { tool: Tool }) {
  const { paper, noteSize, fill, shape, route, brush, brushes, sticker, frame } = useDesk();
  switch (tool) {
    case 'note':
      return (
        <div className="tray settings">
          <div className="swatches">
            <Swatches of={PAPERS} on={paper} onPick={(c) => setDesk({ paper: c })} />
          </div>
          <Words of={SIZE_NAMES} on={noteSize} onPick={(size) => setDesk({ noteSize: size })} names={(id) => `${NOTE_SIZES[id]} wide`} />
        </div>
      );
    case 'shape':
      return (
        <div className="tray settings">
          <div className="choices">
            <Choices of={SHAPE_CHOICES} on={shape} onPick={(id) => setDesk({ shape: id })} />
          </div>
          <div className="swatches">
            <Swatches of={FILLS} on={fill} onPick={(c) => setDesk({ fill: c })} />
          </div>
        </div>
      );
    case 'line':
      return (
        <div className="tray settings">
          <div className="choices">
            <Choices of={ROUTE_CHOICES} on={route} onPick={(id) => setDesk({ route: id })} />
          </div>
        </div>
      );
    case 'pen': {
      const { c, thick } = brushes[brush];
      const change = (next: object) => setDesk({ brushes: { ...brushes, [brush]: { c, thick, ...next } } });
      return (
        <div className="tray settings">
          <div className="choices">
            <Choices
              of={BRUSHES.map((id) => ({ id, icon: id, name: { pen: 'Pen', marker: 'Marker', highlighter: 'Highlighter' }[id] }))}
              on={brush}
              onPick={(id) => setDesk({ brush: id })}
            />
          </div>
          <div className="choices">
            <Thicknesses of={THICK[brush]} on={thick} onPick={(t) => change({ thick: t })} />
          </div>
          <div className="swatches">
            <Swatches of={PENS} on={c} onPick={(i) => change({ c: i })} />
          </div>
        </div>
      );
    }
    case 'section':
      return (
        <div className="tray settings">
          <Words
            of={Object.fromEntries(Object.entries(FRAME_SIZES).map(([id, s]) => [id, s.name])) as Record<keyof typeof FRAME_SIZES, string>}
            on={frame}
            onPick={(id) => setDesk({ frame: id })}
          />
          <p className="mut">Click to place it, or drag any size.</p>
        </div>
      );
    case 'sticker':
      return (
        <div className="tray settings">
          <StickerTray on={sticker} onPick={(id) => setDesk({ sticker: id })} />
        </div>
      );
    case 'card':
      return <PickTicket />;
    default:
      return null;
  }
}
interface WordsProps<T extends string> {
  of: Record<T, string>;
  on: T;
  onPick: (id: T) => void;
  names?: (id: T) => string;
}
const Words = <T extends string>({ of, on, onPick, names }: WordsProps<T>) => (
  <div className="choices">
    {(Object.keys(of) as T[]).map((id) => (
      <button
        type="button"
        key={id}
        className={cx('word', id === on && 'on')}
        aria-pressed={id === on}
        title={names?.(id)}
        onClick={() => onPick(id)}
      >
        {of[id]}
      </button>
    ))}
  </div>
);

const CARD = { w: 280, h: 128 };
const MOST = 30;
/** Finds a ticket and puts a live card of it on the board. */
function PickTicket() {
  const tickets = useBasil((s) => s.tickets);
  const maySee = useLevel('tickets') > 0;
  const [words, setWords] = useState('');
  const wanted = useDeferredValue(words.trim().toLowerCase());
  const found = tickets.filter((t) => `${t.no} ${t.title}`.toLowerCase().includes(wanted)).toSorted((a, b) => (a.at < b.at ? 1 : -1));
  if (!maySee) return null;
  const place = (t: string) => choose([add({ kind: 'card', t, ...CARD, ...roomFor(CARD) }).id]);
  return (
    <div className="tray settings pick">
      <input
        autoFocus
        aria-label="Find a ticket"
        placeholder="Find a ticket"
        value={words}
        onChange={(e) => setWords(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && found[0]) place(found[0].id);
          if (e.key === 'Escape') hold('select');
        }}
      />
      <ul className="scr">
        {found.slice(0, MOST).map((t) => (
          <li key={t.id}>
            <button type="button" className="mi" onClick={() => place(t.id)}>
              <Ring stage={statusOf(t)} />
              <span className="cut">{t.title}</span>
            </button>
          </li>
        ))}
        {!found.length && <li className="mut none-yet">No ticket like that</li>}
      </ul>
    </div>
  );
}
