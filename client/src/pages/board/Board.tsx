// Notes, on a wall. One board is only yours, the other is shared with the team.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Item, Note } from '../../../../shared/model.ts';
import {
  boardOf,
  makePage,
  NOTE_SIZE,
  PAGE_SIZE,
  pageText,
  PAPERS,
  placePages,
  redo,
  undo,
  useItems,
  usePages,
  type BoardId,
} from '../../data/board.ts';
import { upload } from '../../data/pictures.ts';
import { friendly, useBasil, useLevel } from '../../data/store.ts';
import { compose, go, toast, useUi } from '../../nav.ts';
import { Bar, cx, IconButton, Segments } from '../../parts/basics.tsx';
import { FileInput } from '../../parts/FileInput.tsx';
import type { SymbolName } from '../../parts/icons.tsx';
import { NoteEditor } from '../NoteEditor.tsx';
import {
  add,
  boxes,
  camera,
  cameras,
  copy,
  desk,
  edit,
  elementOf,
  hold,
  lookAt,
  moveToOther,
  openBoard,
  PENS,
  remove,
  roomFor,
  setDesk,
  thingOf,
  useDesk,
  type Tool,
} from './desk.ts';
import { listen, open } from './gestures.ts';
import { StickerArt, STICKERS } from './stickers.tsx';
import { Page, Thing } from './Things.tsx';

const BOARDS = [
  { id: 'mine', name: 'Only you' },
  { id: 'team', name: 'Team' },
] as const;

/** `note` is something the address points at: a page opens beside the board, anything else is looked at.
    `on` is whether this is the screen you see. It listens to the keyboard only then. */
export function Board({ note, on }: { note: string; on: boolean }) {
  const teamLevel = useLevel('board');
  const wanted = useDesk((s) => s.board);
  const board: BoardId = teamLevel ? wanted : 'mine';
  const mayChange = board === 'mine' || teamLevel === 2;
  const page = usePages(board).find((n) => n.id === note);
  // Null until it has arrived, which can be a moment after the board opens.
  const where = useBasil(() => note && boardOf(note));
  useEffect(() => {
    if (where) lookAt(note);
  }, [note, where]);
  return (
    <>
      <Bar title="Notes">{teamLevel > 0 && <Segments label="Board" value={board} options={BOARDS} onChange={openBoard} />}</Bar>
      <div className="wall">
        <Surface key={board} board={board} mayChange={mayChange} on={on} />
        {mayChange && <Tools />}
        {page && (
          <aside className="drawer">
            <NoteEditor key={page.id} note={page} mine={board === 'mine'} onClose={() => go('notes')} />
          </aside>
        )}
      </div>
    </>
  );
}

function Surface({ board, mayChange, on }: { board: BoardId; mayChange: boolean; on: boolean }) {
  const items = useItems(board);
  const pages = placePages(usePages(board));
  const { tool, ink, chosen, editing } = useDesk();
  const surface = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const isEmpty = !items.length && !pages.length;

  useLayoutEffect(() => {
    cameras[board].attach(surface.current!, world.current!);
    if (!cameras[board].placed) cameras[board].fit(boxes());
  }, [board, isEmpty]);
  useEffect(() => listen({ surface: surface.current!, frame: frame.current!, line: line.current! }, mayChange), [mayChange]);
  useKeys(on, mayChange);
  usePaste(on, mayChange);

  return (
    <div
      ref={surface}
      className={cx('surface', `t-${tool}`)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const at = camera().toWorld(e.clientX, e.clientY);
        if (mayChange) for (const f of e.dataTransfer.files) void addPicture(f, at);
      }}
    >
      <div ref={world} className="world">
        {pages.map((p) => (
          <Page key={p.note.id} {...p} chosen={chosen.includes(p.note.id)} />
        ))}
        {items.map((i) => (
          <Thing
            key={i.id}
            item={i}
            chosen={chosen.includes(i.id)}
            editing={editing === i.id}
            signed={board === 'team'}
            grip={mayChange && chosen.length === 1 && chosen[0] === i.id}
          />
        ))}
        <svg className="drawing">
          <path ref={line} className="ink" stroke={PENS[ink]} />
        </svg>
      </div>
      {isEmpty && (
        <p className="blank-wall">{mayChange ? 'Double-click anywhere for a post-it, or paste something.' : 'Nothing here yet.'}</p>
      )}
      <div ref={frame} className="frame" />
      {mayChange && chosen.length > 0 && !editing && <Chosen ids={chosen} board={board} />}
    </div>
  );
}

/* Pasting and dropping */
const WIDEST = 420;
async function addPicture(file: File, at = camera().middle) {
  if (!file.type.startsWith('image/')) return;
  toast('Adding your picture');
  try {
    const [img, picture] = await Promise.all([upload(file), createImageBitmap(file)]);
    const scale = Math.min(1, WIDEST / picture.width);
    const [w, h] = [Math.round(picture.width * scale), Math.round(picture.height * scale)];
    const made = add({ kind: 'img', img, w, h, x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) });
    setDesk({ chosen: [made.id] });
    toast('Picture added');
  } catch (e) {
    toast(friendly(e, 'That picture didn’t upload. Try again.'));
  }
}
const isTyping = (e: Event) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as Element).tagName);
/** The board has the keyboard unless something is open over it. */
const isListening = (e: Event) =>
  !isTyping(e) && !useUi.getState().draft && !useUi.getState().searching && !document.querySelector('.drawer');
const COPIED = 'application/x-basil-board';

function usePaste(on: boolean, mayChange: boolean) {
  useEffect(() => {
    if (!on) return;
    const onCopy = (e: ClipboardEvent) => {
      const { chosen } = desk();
      if (!isListening(e) || !chosen.length) return;
      const texts = chosen.map((id) => thingOf(id)).map((t) => (t && 'kind' in t ? t.text : t && pageText(t)));
      e.clipboardData!.setData('text/plain', texts.filter(Boolean).join('\n'));
      e.clipboardData!.setData(COPIED, chosen.join(' '));
      e.preventDefault();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!mayChange || !isListening(e)) return;
      const data = e.clipboardData!;
      const files = [...data.files];
      const copied = data.getData(COPIED);
      const text = data.getData('text/plain').trim();
      e.preventDefault();
      if (files.length) return files.forEach((f) => void addPicture(f));
      if (copied) return setDesk({ chosen: copy(copied.split(' ')) });
      if (!text) return;
      const made = add({ kind: 'note', ...NOTE_SIZE, ...roomFor(NOTE_SIZE), c: desk().paper, text: text.slice(0, 5000) });
      setDesk({ tool: 'select', chosen: [made.id] });
    };
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
    };
  }, [on, mayChange]);
}

const TOOL_KEYS: Record<string, Tool> = { v: 'select', h: 'hand', n: 'note', t: 'text', p: 'pen', s: 'sticker' };
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function useKeys(on: boolean, mayChange: boolean) {
  useEffect(() => {
    if (!on) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isListening(e) || e.altKey) return;
      const { chosen } = desk();
      const key = e.key.toLowerCase();
      const command = e.metaKey || e.ctrlKey;
      const arrow = ARROWS[e.key];
      const act = (): (() => void) | undefined => {
        if (key === 'escape') return () => hold('select');
        if (command && key === 'a') return () => setDesk({ tool: 'select', chosen: boxes().map((b) => b.id) });
        if (!mayChange) return;
        if (command && key === 'z') return e.shiftKey ? redo : undo;
        if (command && key === 'd') return () => setDesk({ chosen: copy(chosen) });
        if (command) return;
        if (key in TOOL_KEYS) return () => hold(TOOL_KEYS[key]!);
        if (!chosen.length) return;
        if (key === 'backspace' || key === 'delete') return () => removeAndSay(chosen);
        if (key === 'enter') return () => open(chosen[0]!, true);
        if (arrow) {
          const step = e.shiftKey ? 10 : 1;
          const at = new Map(boxes().map((b) => [b.id, b]));
          return () => edit(chosen, (id) => ({ x: at.get(id)!.x + arrow[0] * step, y: at.get(id)!.y + arrow[1] * step }));
        }
      };
      const run = act();
      if (!run) return;
      e.preventDefault();
      run();
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, [on, mayChange]);
}
function removeAndSay(ids: string[]) {
  remove(ids);
  toast(ids.length > 1 ? `${ids.length} things deleted` : 'Deleted', 'Undo', undo);
}

/** What you can do with the things you have chosen. It stays above them while you pan and zoom. */
function Chosen({ ids, board }: { ids: string[]; board: BoardId }) {
  const bar = useRef<HTMLDivElement>(null);
  const mayShare = useLevel('board') === 2;
  const mayAsk = useLevel('tickets') > 0;
  const things = ids.map(thingOf).filter((t): t is Item | Note => !!t);
  const items = things.filter((t): t is Item => 'kind' in t);
  const kinds = new Set(items.map((i) => i.kind));
  const only = things.length === 1 ? things[0] : undefined;
  const isPage = !!only && !('kind' in only);
  const text = only && ('kind' in only ? only.text : `${only.title}\n${pageText(only)}`);

  useLayoutEffect(() => {
    const follow = () => {
      const at = ids.map((id) => elementOf(id)?.getBoundingClientRect()).filter((r) => !!r);
      const el = bar.current;
      if (!at.length || !el) return;
      const wall = el.parentElement!.getBoundingClientRect();
      const middle = (Math.min(...at.map((r) => r.left)) + Math.max(...at.map((r) => r.right))) / 2 - wall.left;
      const top = Math.min(...at.map((r) => r.top)) - wall.top - 52;
      const half = el.offsetWidth / 2 + 8;
      const x = Math.min(wall.width - half, Math.max(half, middle));
      const below = Math.max(...at.map((r) => r.bottom)) - wall.top + 12;
      el.style.transform = `translate(calc(${x}px - 50%), ${top < 6 ? Math.min(below, wall.height - 120) : top}px)`;
    };
    follow();
    return camera().follow(follow);
  });
  const paint = (c: number) =>
    edit(
      items.filter((i) => i.kind === 'note' || i.kind === 'draw').map((i) => i.id),
      () => ({ c }),
    );
  const colours = kinds.has('note') ? PAPERS : kinds.has('draw') ? PENS : [];
  const makeTicket = () => {
    const [title = '', ...rest] = (text ?? '').trim().split('\n');
    compose({ kind: 'ticket', title: title.slice(0, 200), brief: rest.join('\n').trim() });
  };
  return (
    <div ref={bar} className="chosen-bar" role="toolbar" aria-label="What to do with it">
      {colours.map((c, i) => (
        <button
          type="button"
          key={c}
          className="swatch"
          style={{ background: c }}
          aria-label={`Colour ${i + 1}`}
          onClick={() => paint(i)}
        />
      ))}
      {isPage && (
        <button type="button" className="ghost" onClick={() => go(`notes/${only.id}`)}>
          Open
        </button>
      )}
      {!!text?.trim() && mayAsk && (
        <button type="button" className="ghost" onClick={makeTicket}>
          Make ticket
        </button>
      )}
      {items.length > 0 && <IconButton icon="copy" label="Duplicate" onClick={() => setDesk({ chosen: copy(ids) })} />}
      {mayShare && (
        <IconButton
          icon={board === 'mine' ? 'people' : 'lock'}
          label={board === 'mine' ? 'Move to the team’s board' : 'Move to your own board'}
          onClick={() => {
            moveToOther(ids);
            toast(board === 'mine' ? 'Now on the team’s board' : 'Now on your own board', 'Undo', undo);
          }}
        />
      )}
      <IconButton icon="trash" label="Delete" onClick={() => removeAndSay(ids)} />
    </div>
  );
}

/** What you can pick up, at the bottom of the board. */
function Tools() {
  const { tool, paper, ink, sticker } = useDesk();
  const file = useRef<HTMLInputElement>(null);
  const button = (id: Tool, name: string, icon: SymbolName) => (
    <IconButton
      icon={icon}
      size={21}
      label={name}
      className={cx(tool === id && 'on')}
      aria-pressed={tool === id}
      onClick={() => hold(id)}
    />
  );
  return (
    <>
      <div className="tools">
        {tool === 'note' && <Colours of={PAPERS} on={paper} onPick={(c) => setDesk({ paper: c })} />}
        {tool === 'pen' && <Colours of={PENS} on={ink} onPick={(c) => setDesk({ ink: c })} />}
        {tool === 'sticker' && (
          <div className="tray stickers">
            {Object.entries(STICKERS).map(([id, s]) => (
              <button type="button" key={id} aria-label={s.name} aria-pressed={id === sticker} onClick={() => setDesk({ sticker: id })}>
                <StickerArt id={id} />
              </button>
            ))}
          </div>
        )}
        <div className="tray" role="toolbar" aria-label="Tools">
          {button('select', 'Select (V)', 'cursor')}
          {button('hand', 'Move around (H)', 'hand')}
          <i />
          <button
            type="button"
            className={cx('make', tool === 'note' && 'on')}
            aria-label="Post-it (N)"
            title="Post-it (N)"
            aria-pressed={tool === 'note'}
            onClick={() => hold('note')}
          >
            <span className="mini-note" style={{ background: PAPERS[paper] }} />
          </button>
          {button('text', 'Text (T)', 'text')}
          {button('pen', 'Pen (P)', 'pen')}
          <button
            type="button"
            className={cx('make', tool === 'sticker' && 'on')}
            aria-label="Stickers (S)"
            title="Stickers (S)"
            aria-pressed={tool === 'sticker'}
            onClick={() => hold('sticker')}
          >
            <StickerArt id={STICKERS[sticker]!.w === 100 ? sticker : 'heart'} />
          </button>
          <IconButton icon="picture" size={21} label="Picture" onClick={() => file.current!.click()} />
          <IconButton
            icon="page"
            size={21}
            label="Page, for longer notes"
            onClick={() => {
              go(`notes/${makePage(desk().board, roomFor(PAGE_SIZE)).id}`);
            }}
          />
        </div>
      </div>
      <Zoom />
      <FileInput ref={file} onPick={addPicture} />
    </>
  );
}
const Colours = ({ of, on, onPick }: { of: string[]; on: number; onPick: (i: number) => void }) => (
  <div className="tray">
    {of.map((c, i) => (
      <button
        type="button"
        key={c}
        className={cx('swatch', i === on && 'on')}
        style={{ background: c }}
        aria-label={`Colour ${i + 1}`}
        aria-pressed={i === on}
        onClick={() => onPick(i)}
      />
    ))}
  </div>
);
function Zoom() {
  const board = useDesk((s) => s.board);
  const [zoom, setZoom] = useState(cameras[board].zoom);
  useEffect(() => {
    const show = () => setZoom(cameras[board].zoom);
    show();
    return cameras[board].follow(show);
  }, [board]);
  return (
    <div className="tray zoom">
      <IconButton icon="undo" label="Undo" onClick={undo} />
      <IconButton icon="undo" label="Redo" className="flip" onClick={redo} />
      <i />
      <IconButton icon="minus" label="Zoom out" onClick={() => camera().zoomBy(1 / 1.25)} />
      <button type="button" className="pct" title="Show everything" onClick={() => camera().fit(boxes())}>
        {Math.round(zoom * 100)}%
      </button>
      <IconButton icon="plus" label="Zoom in" onClick={() => camera().zoomBy(1.25)} />
    </div>
  );
}
