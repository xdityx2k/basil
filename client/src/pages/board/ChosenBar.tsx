import { useLayoutEffect, useRef } from 'react';
import type { ItemKind } from '../../../../shared/model.ts';
import { MINE, pageText, PAPERS, undo, useBoards } from '../../data/board.ts';
import { useLevel } from '../../data/store.ts';
import { compose, go, toast } from '../../nav.ts';
import { IconButton } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { Menu, MenuItem } from '../../parts/overlay.tsx';
import { camera, copy, edit, elementOf, FILLS, isItem, moveToBoard, PENS, setDesk, thingOf } from './desk.ts';
import { removeAndSay } from './input.ts';

const NONE: string[] = [];
const coloursOf = (kind?: ItemKind) =>
  kind === 'note' || kind === 'section' ? PAPERS : kind === 'draw' || kind === 'line' ? PENS : kind === 'shape' ? FILLS : NONE;

/** What you can do with the things you have chosen. It stays above them while you pan and zoom. */
export function ChosenBar({ ids, board }: { ids: string[]; board: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const others = [{ id: MINE, name: 'My board' }, ...useBoards().flatMap((b) => (b.level === 2 ? b.board : []))].filter(
    (o) => o.id !== board,
  );
  const mayAsk = useLevel('tickets') > 0;
  const things = ids.map(thingOf).filter((t) => !!t);
  const items = things.filter(isItem);
  const only = things.length === 1 ? things[0] : undefined;
  const isPage = !!only && !isItem(only);
  const text = only && (isItem(only) ? only.text : `${only.title}\n${pageText(only)}`);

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
  const colours = coloursOf(items[0]?.kind);
  const paint = (c: number) =>
    edit(
      items.filter((i) => coloursOf(i.kind) === colours).map((i) => i.id),
      () => ({ c }),
    );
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
      {others.length > 0 && (
        <Menu className="ib" label="Move to another board" button={<Symbol name="share" />} end>
          {(close) => (
            <>
              <h3>Move to</h3>
              <ul className="scr">
                {others.map((o) => (
                  <MenuItem
                    key={o.id}
                    onClick={() => {
                      close();
                      moveToBoard(ids, o.id);
                      toast(`Moved to ${o.name}`, 'Undo', undo);
                    }}
                  >
                    {o.name}
                  </MenuItem>
                ))}
              </ul>
            </>
          )}
        </Menu>
      )}
      <IconButton icon="trash" label="Delete" onClick={() => removeAndSay(ids)} />
    </div>
  );
}
