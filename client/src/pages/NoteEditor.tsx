// A note is a list of blocks, each its own text box. Only the block being typed in is ever redrawn.
import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Block, BlockType, Note } from '../../../shared/model.ts';
import { usePerson } from '../data/people.ts';
import { safeImg, upload } from '../data/pictures.ts';
import { drop, friendly, get, patch, put, useBasil, useLevel } from '../data/store.ts';
import { now, when } from '../data/time.ts';
import { addTask, newId, useTicket } from '../data/work.ts';
import { compose, go, toast } from '../nav.ts';
import { Check, cx, IconButton, Switch } from '../parts/basics.tsx';
import { FileInput } from '../parts/FileInput.tsx';
import type { SymbolName } from '../parts/icons.tsx';
import { Dots, Menu, MenuItem } from '../parts/overlay.tsx';
import { GrowingText } from '../parts/text.tsx';
import { openBoard } from './board/desk.ts';

const STYLES: { t: BlockType; name: string; icon: SymbolName; typed?: RegExp }[] = [
  { t: 'p', name: 'Text', icon: 'text' },
  { t: 'h', name: 'Heading', icon: 'heading', typed: /^#{1,3} / },
  { t: 'li', name: 'Bullet', icon: 'bullet', typed: /^[-*] / },
  { t: 'todo', name: 'To-do', icon: 'todo', typed: /^\[\s?\] / },
  { t: 'q', name: 'Quote', icon: 'quote', typed: /^> / },
];
const nameOf = (t: BlockType) => STYLES.find((s) => s.t === t)?.name ?? '';
const newBlock = (t: BlockType = 'p', x = ''): Block => ({ k: newId('b'), t, x });
/** Enter carries on a list, and starts plain text after anything else. */
const following = (t: BlockType): BlockType => (t === 'li' || t === 'todo' ? t : 'p');
const restyle = (b: Block, t: BlockType, x = b.x): Block => ({ k: b.k, t, x, ...(t === 'todo' && { done: false }) });

const SAVE_AFTER = 700;

export function NoteEditor({ note, mine, onClose }: { note: Note; mine: boolean; onClose: () => void }) {
  const editor = useEditor(note, mine);
  const { title, blocks, at } = editor;
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="pane" ref={editor.box} onFocus={editor.onFocus} onBlur={editor.onBlur}>
      <NoteBar note={note} mine={mine} editor={editor} onClose={onClose} />
      <div className="body">
        <div className="paper">
          <GrowingText
            className="n-title"
            aria-label="Title"
            placeholder="Title"
            value={title}
            onChange={(e) => editor.setTitle(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              editor.focus(blocks[0]!.k, 0);
            }}
          />
          {blocks.map((b) => (
            <BlockRow key={b.k} block={b} alone={blocks.length === 1} active={at === b.k} act={editor.act} />
          ))}
          <button type="button" className="tail" aria-label="Write at the end" tabIndex={-1} onClick={editor.writeAtEnd} />
        </div>
      </div>
      <div className="fmt" role="toolbar" aria-label="Style">
        {STYLES.map((s) => (
          <IconButton
            key={s.t}
            icon={s.icon}
            label={s.name}
            className={cx(blocks.find((b) => b.k === at)?.t === s.t && 'on')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.setStyle(s.t)}
          />
        ))}
        <IconButton icon="picture" label="Picture" onClick={() => file.current!.click()} />
        <FileInput ref={file} onPick={editor.addPicture} />
      </div>
    </div>
  );
}

type Editor = ReturnType<typeof useEditor>;
function NoteBar({ note, mine, editor, onClose }: { note: Note; mine: boolean; editor: Editor; onClose: () => void }) {
  const person = usePerson();
  const tickets = useBasil((s) => s.tickets);
  const { me, admin } = get();
  const linked = useTicket(note.tk ?? '');
  const coll = mine ? 'mynotes' : 'notes';
  const mayShare = useLevel('board') === 2;
  const canMove = mine || (mayShare && (!note.owner || note.owner === me || admin));

  const share = () => {
    const doc = { ...note, ...editor.stop(), up: now() };
    drop(coll, note.id);
    put(mine ? 'notes' : 'mynotes', doc);
    openBoard(mine ? 'team' : 'mine');
    toast(mine ? 'On the team’s board now' : 'Only you can see it now');
  };
  const remove = () => {
    const doc = { ...note, ...editor.stop() };
    drop(coll, note.id);
    go('notes');
    toast('Note deleted', 'Undo', () => put(coll, doc));
  };
  return (
    <header className="bar">
      <IconButton icon="x" label="Close" onClick={onClose} />
      <span className="mut nw">
        {mine ? 'Edited ' : `${person(note.by ?? '').first}, `}
        {when(note.up)}
      </span>
      <span className="grow" />
      {canMove && mayShare && (
        <label className="chip lbl">
          Team can see
          <Switch on={!mine} label="Share with team" onClick={share} />
        </label>
      )}
      <Menu className="ib" label="More" end button={<Dots />}>
        {(close) => (
          <div className="scr">
            {linked ? (
              <ul>
                <MenuItem onClick={() => go(linked.id)}>Open {linked.title}</MenuItem>
                <MenuItem onClick={() => (patch(coll, note.id, { tk: '' }), close())}>Remove link to {linked.no}</MenuItem>
              </ul>
            ) : (
              <>
                <h3>Link to a ticket</h3>
                <ul>
                  {tickets.map((t) => (
                    <MenuItem key={t.id} onClick={() => (patch(coll, note.id, { tk: t.id }), close())}>
                      {t.title}
                    </MenuItem>
                  ))}
                </ul>
              </>
            )}
            {canMove && (
              <ul className="last">
                <MenuItem red onClick={remove}>
                  Delete note
                </MenuItem>
              </ul>
            )}
          </div>
        )}
      </Menu>
    </header>
  );
}

/* What a block can ask the editor to do. This object never changes, so blocks that didn't change are not redrawn. */
interface Actions {
  focused(k: string): void;
  typed(k: string, text: string): void;
  key(k: string, e: KeyboardEvent<HTMLTextAreaElement>): void;
  check(k: string): void;
  remove(k: string): void;
}
const BlockRow = memo(function BlockRow({ block: b, alone, active, act }: { block: Block; alone: boolean; active: boolean; act: Actions }) {
  if (b.t === 'img')
    return (
      <figure className="b-img">
        {safeImg(b.img) && <img src={safeImg(b.img)} alt="" />}
        <IconButton icon="x" size={15} label="Remove picture" onClick={() => act.remove(b.k)} />
      </figure>
    );
  const hint = alone && !b.x ? 'Start writing' : active && b.t !== 'p' ? nameOf(b.t) : '';
  return (
    <div className={cx('b', `b-${b.t}`, b.done && 'done')}>
      {b.t === 'li' && <i className="dot" />}
      {b.t === 'todo' && <Check on={b.done} label={b.x || 'To-do'} onClick={() => act.check(b.k)} />}
      <GrowingText
        data-k={b.k}
        aria-label={nameOf(b.t)}
        placeholder={hint}
        value={b.x}
        onFocus={() => act.focused(b.k)}
        onChange={(e) => act.typed(b.k, e.target.value)}
        onKeyDown={(e) => act.key(b.k, e)}
      />
      {b.t === 'todo' && b.x && (
        <span className="b-act">
          <button
            type="button"
            className="btn sml"
            onClick={() => {
              addTask(b.x);
              toast('Added to your tasks', 'Open', () => go('today'));
            }}
          >
            Task
          </button>
          <button type="button" className="btn sml" onClick={() => compose({ kind: 'ticket', title: b.x })}>
            Ticket
          </button>
        </span>
      )}
    </div>
  );
});

function useEditor(note: Note, mine: boolean) {
  const [state, setState] = useState(() => ({ title: note.title, blocks: note.blocks.length ? note.blocks : [newBlock()] }));
  const [at, setAt] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(state);
  const timer = useRef<number>(undefined);
  const typing = useRef(false);
  const cursor = useRef<{ k: string; pos: number } | null>(null);
  const coll = mine ? 'mynotes' : 'notes';

  /* Saving, a moment after the last key, and at once when you leave. */
  const save = () => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    patch(coll, note.id, { ...live.current, up: now(), by: get().me });
  };
  // Sharing a note moves it, so the timer always asks for the newest version of save.
  const latestSave = useRef(save);
  useLayoutEffect(() => {
    latestSave.current = save;
  });
  const change = (next: Partial<typeof state>) => {
    live.current = { ...live.current, ...next };
    setState(live.current);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => latestSave.current(), SAVE_AFTER);
  };
  useEffect(() => {
    const leave = () => latestSave.current();
    addEventListener('pagehide', leave);
    return () => {
      removeEventListener('pagehide', leave);
      leave();
    };
  }, []);

  // Take in someone else's edits, but never while you are writing here.
  useEffect(() => {
    if (typing.current || timer.current !== undefined) return;
    live.current = { title: note.title, blocks: note.blocks.length ? note.blocks : live.current.blocks };
    setState(live.current);
  }, [note.title, note.blocks]);

  // After a block is split, joined or restyled, the cursor goes where writing continues.
  useLayoutEffect(() => {
    if (!cursor.current) return;
    const { k, pos } = cursor.current;
    cursor.current = null;
    const el = box.current!.querySelector<HTMLTextAreaElement>(`[data-k="${CSS.escape(k)}"]`);
    el?.focus();
    el?.setSelectionRange(pos, pos);
  });
  const focus = (k: string, pos: number) => {
    cursor.current = { k, pos };
    setAt(k);
    // A new object, so the effect above runs even when the text didn't change.
    setState((s) => ({ ...s }));
  };

  const [act] = useState<Actions>(() => {
    const index = (k: string) => live.current.blocks.findIndex((b) => b.k === k);
    /** Puts other blocks in the place of one. */
    const replace = (k: string, ...by: Block[]) => change({ blocks: live.current.blocks.flatMap((b) => (b.k === k ? by : [b])) });
    return {
      focused: setAt,
      check(k) {
        const b = live.current.blocks[index(k)]!;
        replace(k, { ...b, done: !b.done });
      },
      remove: (k) => replace(k),
      typed(k, text) {
        const b = live.current.blocks[index(k)]!;
        const style = b.t === 'p' && STYLES.find((s) => s.typed?.test(text));
        if (style) {
          replace(k, restyle(b, style.t, text.replace(style.typed!, '')));
          return focus(k, 0);
        }
        const [first = '', ...rest] = text.split('\n');
        const more = rest.map((x) => newBlock(following(b.t), x));
        replace(k, { ...b, x: first }, ...more);
        const last = more.at(-1);
        if (last) focus(last.k, last.x.length);
      },
      key(k, e) {
        const { blocks } = live.current;
        const i = index(k);
        const b = blocks[i]!;
        const { selectionStart: start, selectionEnd: end } = e.currentTarget;
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          if (!b.x && b.t !== 'p') {
            replace(k, restyle(b, 'p'));
            return focus(k, 0);
          }
          const next = newBlock(following(b.t), b.x.slice(end));
          replace(k, { ...b, x: b.x.slice(0, start) }, next);
          return focus(next.k, 0);
        }
        if (e.key === 'Backspace' && start === 0 && end === 0) {
          const before = blocks[i - 1];
          if (b.t === 'p' && !before) return;
          e.preventDefault();
          if (b.t !== 'p') {
            replace(k, restyle(b, 'p'));
            return focus(k, 0);
          }
          if (before!.t === 'img') return replace(before!.k);
          change({ blocks: blocks.filter((x) => x !== b).map((x) => (x === before ? { ...x, x: x.x + b.x } : x)) });
          return focus(before!.k, before!.x.length);
        }
        const step = e.key === 'ArrowUp' && start === 0 ? -1 : e.key === 'ArrowDown' && start === b.x.length ? 1 : 0;
        if (!step) return;
        let j = i + step;
        while (blocks[j]?.t === 'img') j += step;
        const to = blocks[j];
        if (!to) return;
        e.preventDefault();
        focus(to.k, step < 0 ? to.x.length : 0);
      },
    };
  });

  return {
    ...state,
    at,
    box,
    act,
    focus,
    setTitle: (title: string) => change({ title }),
    onFocus: () => {
      typing.current = true;
    },
    onBlur: () => {
      typing.current = false;
      save();
    },
    /** Hands over the latest text and stops saving it, because the note is about to move or go. */
    stop() {
      clearTimeout(timer.current);
      timer.current = undefined;
      return live.current;
    },
    setStyle(t: BlockType) {
      const { blocks } = live.current;
      const b = blocks.find((x) => x.k === at && x.t !== 'img') ?? blocks.at(-1)!;
      change({ blocks: blocks.map((x) => (x === b ? restyle(b, t) : x)) });
      focus(b.k, b.x.length);
    },
    writeAtEnd() {
      const last = live.current.blocks.at(-1);
      if (last && last.t !== 'img' && !last.x) return focus(last.k, 0);
      const b = newBlock();
      change({ blocks: [...live.current.blocks, b] });
      focus(b.k, 0);
    },
    async addPicture(file: File) {
      toast('Adding your picture');
      try {
        const picture: Block = { k: newId('b'), t: 'img', x: '', img: await upload(file) };
        const { blocks } = live.current;
        const i =
          Math.max(
            0,
            blocks.findIndex((b) => b.k === at),
          ) + 1;
        change({ blocks: [...blocks.slice(0, i), picture, ...(blocks[i] ? blocks.slice(i) : [newBlock()])] });
        toast('Picture added');
      } catch (e) {
        toast(friendly(e, 'That picture didn’t upload. Try again.'));
      }
    },
  };
}
