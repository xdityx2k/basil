// Every shortcut on a board, the same ones as in Miro. The list of shortcuts people see is made from this table.
import { useEffect } from 'react';
import { redo, undo } from '../../data/board.ts';
import { useUi } from '../../nav.ts';
import {
  chooseNext,
  chooseTowards,
  clearText,
  duplicate,
  duplicateTo,
  group,
  moveBy,
  removeAndSay,
  restack,
  toggleLock,
  toggleMark,
  ungroup,
} from './commands.ts';
import { boxes, boxesOf, camera, choose, desk, hold, isLocked, setDesk, type Tool } from './desk.ts';
import { putDown } from './hands/make.ts';
import { openThing } from './hands/move.ts';

export interface Shortcut {
  name: string;
  /** Written as "mod+shift+z". "mod" is Command on a Mac and Control elsewhere. The first one is shown. */
  keys: string[];
  run: () => void;
  /** Needs something to be chosen. */
  chosen?: boolean;
  /** Also for people who can only look. */
  view?: boolean;
}
const tool = (name: string, id: Tool, ...keys: string[]): Shortcut => ({ name, keys, run: () => hold(id) });
const shape = (name: string, id: 'rect' | 'oval', key: string): Shortcut => ({
  name,
  keys: [key],
  run: () => {
    hold('shape');
    setDesk({ shape: id });
  },
});
const flip = (name: string, what: 'grid' | 'map' | 'comments', key: string): Shortcut => ({
  name,
  keys: [key],
  view: true,
  run: () => setDesk({ [what]: !desk()[what] }),
});
/** The same thing in four directions. */
const ways = (name: string, before: string, more: Partial<Shortcut>, run: (x: number, y: number) => void): Shortcut[] =>
  (
    [
      ['left', -1, 0],
      ['right', 1, 0],
      ['up', 0, -1],
      ['down', 0, 1],
    ] as const
  ).map(([way, x, y]) => ({ name: x === -1 ? name : '', keys: [`${before}arrow${way}`], run: () => run(x, y), ...more }));
const nudge = (x: number, y: number) => {
  const { chosen, may } = desk();
  // With nothing to move, the arrows move the board.
  if (chosen.length && may.change) moveBy(chosen, { x, y });
  else camera().pan(-x * 60, -y * 60);
};
const enter = () => {
  const { chosen, tool } = desk();
  if (chosen.length === 1) openThing(chosen[0]!, true);
  else if (!chosen.length && (tool === 'note' || tool === 'select')) putDown('note', camera().view);
};
const everything = () => boxes().flatMap((b) => (isLocked(b.id) ? [] : b.id));

export const SHORTCUTS: Record<string, Shortcut[]> = {
  Tools: [
    { ...tool('Select', 'select', 'v', '1'), view: true },
    { ...tool('Hand', 'hand', 'h'), view: true },
    tool('Post-it', 'note', 'n', '2'),
    tool('Text', 'text', 't', '3'),
    tool('Shape', 'shape', 's', '4'),
    shape('Rectangle', 'rect', 'r'),
    shape('Oval', 'oval', 'o'),
    tool('Line or arrow', 'line', 'l', '5'),
    tool('Pen', 'pen', 'p', '6'),
    tool('Eraser', 'eraser', 'e'),
    tool('Frame', 'section', 'f', '7'),
    { ...tool('Comment', 'comment', 'c', '8'), view: true },
    tool('Ticket card', 'card', 'd'),
    tool('Stickers', 'sticker', 'k', '9'),
  ],
  Moving: [
    { name: 'Zoom in', keys: ['mod+='], view: true, run: () => camera().zoomTo(camera().zoom * 1.3) },
    { name: 'Zoom out', keys: ['mod+-'], view: true, run: () => camera().zoomTo(camera().zoom / 1.3) },
    { name: 'Zoom to 100%', keys: ['mod+0'], view: true, run: () => camera().zoomTo(1) },
    { name: 'Show everything', keys: ['alt+1', 'shift+1'], view: true, run: () => camera().fit(boxes()) },
    {
      name: 'Zoom to what is chosen',
      keys: ['alt+2', 'shift+2'],
      chosen: true,
      view: true,
      run: () => camera().fit(boxesOf(desk().chosen), 2),
    },
    { name: 'Find on this board', keys: ['mod+f'], view: true, run: () => setDesk({ finding: true }) },
    flip('Map', 'map', 'm'),
    flip('Grid', 'grid', 'g'),
    flip('Show or hide comments', 'comments', 'shift+c'),
    ...ways('Move by a little', '', { view: true }, nudge),
    ...ways('Move by more', 'shift+', { view: true }, (x, y) => nudge(x * 10, y * 10)),
  ],
  Choosing: [
    { name: 'Choose everything', keys: ['mod+a'], run: () => choose(everything()) },
    { name: 'Next thing', keys: ['tab'], view: true, run: () => chooseNext(1) },
    { name: 'The one before', keys: ['shift+tab'], view: true, run: () => chooseNext(-1) },
    ...ways('The nearest one that way', 'mod+', { chosen: true, view: true }, (x, y) => chooseTowards({ x, y })),
    { name: 'Write on it, or a new post-it', keys: ['enter'], run: enter },
    { name: 'Let go', keys: ['escape'], view: true, run: () => hold('select') },
  ],
  Changing: [
    { name: 'Undo', keys: ['mod+z'], run: undo },
    { name: 'Redo', keys: ['mod+shift+z', 'mod+y'], run: redo },
    { name: 'Duplicate', keys: ['mod+d'], chosen: true, run: () => duplicate() },
    ...ways('Duplicate to that side', 'alt+', { chosen: true }, (x, y) => duplicateTo({ x, y })),
    { name: 'Group', keys: ['mod+g'], chosen: true, run: group },
    { name: 'Ungroup', keys: ['mod+shift+g'], chosen: true, run: ungroup },
    { name: 'Lock or unlock', keys: ['mod+shift+l'], chosen: true, run: toggleLock },
    { name: 'Bring to front', keys: ['pageup'], chosen: true, run: () => restack('front') },
    { name: 'Send to back', keys: ['pagedown'], chosen: true, run: () => restack('back') },
    { name: 'Bring forward', keys: ['shift+pageup'], chosen: true, run: () => restack('forward') },
    { name: 'Send backward', keys: ['shift+pagedown'], chosen: true, run: () => restack('backward') },
    { name: 'Bold', keys: ['mod+b'], chosen: true, run: () => toggleMark('b') },
    { name: 'Italic', keys: ['mod+i'], chosen: true, run: () => toggleMark('i') },
    { name: 'Underline', keys: ['mod+u'], chosen: true, run: () => toggleMark('u') },
    { name: 'Clear the words', keys: ['mod+backspace'], chosen: true, run: clearText },
    { name: 'Delete', keys: ['backspace', 'delete'], chosen: true, run: () => removeAndSay(desk().chosen) },
  ],
};
const TABLE = new Map(
  Object.values(SHORTCUTS)
    .flat()
    .flatMap((s) => s.keys.map((k) => [k, s] as const)),
);

/** The key itself, even where Option or Shift turns it into another letter. */
const keyOf = ({ code, key }: KeyboardEvent) =>
  /^(?:Key|Digit)(.)$/.exec(code)?.[1]?.toLowerCase() ?? (key === '+' ? '=' : key.toLowerCase());
const comboOf = (e: KeyboardEvent) =>
  [(e.metaKey || e.ctrlKey) && 'mod', e.altKey && 'alt', e.shiftKey && 'shift', keyOf(e)].filter(Boolean).join('+');

const isTyping = (e: Event) => !!(e.target as Element).closest?.('input, textarea, select');
/** The board has the keyboard unless something is open over it. */
export const isListening = (e: Event) =>
  !isTyping(e) &&
  !useUi.getState().draft &&
  !useUi.getState().searching &&
  ![...document.querySelectorAll('.drawer, .veil')].some((x) => x.checkVisibility());

export function useKeys(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isListening(e)) return;
      if (e.key === '?') return setDesk({ help: true });
      const found = TABLE.get(comboOf(e));
      const { chosen, may } = desk();
      if (!found || (found.chosen && !chosen.length)) return;
      if (!may.change && !found.view) return;
      if (!may.talk && found.keys[0] === 'c') return;
      e.preventDefault();
      e.stopPropagation();
      found.run();
    };
    // Before the rest of Basil, which uses some of the same keys.
    addEventListener('keydown', onKeyDown, { capture: true });
    return () => removeEventListener('keydown', onKeyDown, { capture: true });
  }, [on]);
}
