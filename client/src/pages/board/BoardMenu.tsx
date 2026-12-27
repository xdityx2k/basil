// The menu of a right click: everything you can do, with its shortcut.
import { useLayoutEffect, useRef } from 'react';
import { MINE, undo, useBoards } from '../../data/board.ts';
import { toast } from '../../nav.ts';
import { boxes, camera, desk, isLocked, itemOf, setDesk, useDesk } from './desk.ts';
import { moveToBoard } from './commands.ts';
import { putDown } from './hands/make.ts';
import { SHORTCUTS, type Shortcut } from './keys.ts';
import { Keys } from './Shortcuts.tsx';

const named = new Map(
  Object.values(SHORTCUTS)
    .flat()
    .map((s) => [s.name, s]),
);
const FOR_THINGS = [
  ['Duplicate', 'Group', 'Ungroup', 'Lock or unlock'],
  ['Bring to front', 'Bring forward', 'Send backward', 'Send to back'],
  ['Zoom to what is chosen'],
];
const FOR_THE_BOARD = [
  ['Choose everything', 'Show everything', 'Find on this board'],
  ['Map', 'Grid', 'Show or hide comments'],
];

/** Only what makes sense for what is chosen. */
function fits(name: string, chosen: string[]) {
  const groups = chosen.map((id) => itemOf(id)?.g);
  const isLine = chosen.every((id) => itemOf(id)?.kind === 'section');
  if (name === 'Group') return chosen.length > 1 && !(groups[0] && groups.every((g) => g === groups[0]));
  if (name === 'Ungroup') return groups.some(Boolean);
  if (chosen.length && chosen.every(isLocked)) return name === 'Lock or unlock' || name === 'Zoom to what is chosen';
  return !(isLine && FOR_THINGS[1]!.includes(name));
}

export function BoardMenu({ board }: { board: string }) {
  const { menu, chosen } = useDesk();
  const box = useRef<HTMLDivElement>(null);
  const others = [{ id: MINE, name: 'My board' }, ...useBoards().flatMap((b) => (b.level === 2 ? b.board : []))].filter(
    (b) => b.id !== board,
  );
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !menu) return;
    const { clientWidth, clientHeight } = el.parentElement!;
    el.style.left = `${Math.min(menu.x, clientWidth - el.offsetWidth - 10)}px`;
    el.style.top = `${Math.max(10, Math.min(menu.y, clientHeight - el.offsetHeight - 10))}px`;
  }, [menu]);
  if (!menu) return null;
  const run = (what: () => void) => () => {
    setDesk({ menu: null });
    what();
  };
  const line = (s: Shortcut) => (
    <li key={s.name}>
      <button type="button" className="mi" onClick={run(s.run)}>
        <span className="grow">{s.name === 'Lock or unlock' && chosen.every(isLocked) ? 'Unlock' : s.name.replace(' or unlock', '')}</span>
        <Keys combo={s.keys[0]!} />
      </button>
    </li>
  );
  const groups = (chosen.length ? FOR_THINGS : FOR_THE_BOARD).map((names) =>
    names.filter((n) => fits(n, chosen)).map((n) => named.get(n)!),
  );
  const post = () => putDown('note', camera().toWorld(...onScreen(box.current!, menu)));
  const send = (id: string, name: string) => {
    moveToBoard(desk().chosen, id);
    toast(`Moved to ${name}`, 'Undo', undo);
  };
  return (
    <div ref={box} className="menu own board-menu">
      {!chosen.length && (
        <ul>
          <li>
            <button type="button" className="mi" onClick={run(post)}>
              Post-it here
            </button>
          </li>
        </ul>
      )}
      {groups
        .filter((g) => g.length)
        .map((g) => (
          <ul key={g[0]!.name}>{g.map(line)}</ul>
        ))}
      {chosen.length > 0 && !chosen.some(isLocked) && others.length > 0 && (
        <>
          <h3>Move to</h3>
          <ul className="scr few">
            {others.map((o) => (
              <li key={o.id}>
                <button type="button" className="mi" onClick={run(() => send(o.id, o.name))}>
                  {o.name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {!chosen.length && !boxes().length && <p className="mut none-yet">This board is empty</p>}
    </div>
  );
}
/** Where a place on the surface is in the window. */
function onScreen(el: HTMLElement, { x, y }: { x: number; y: number }): [number, number] {
  const { left, top } = el.parentElement!.getBoundingClientRect();
  return [left + x, top + y];
}
