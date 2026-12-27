// Around what you have chosen: its frame with handles, dots to connect it, and what you can do with it. All of it lies over the
// board and keeps its size, so it follows the view by itself.
import { useLayoutEffect, useRef } from 'react';
import { ROUTES, type Item, type ItemKind } from '../../../../shared/model.ts';
import { MINE, pageText, PAPERS } from '../../data/board.ts';
import { useLevel } from '../../data/store.ts';
import { react } from '../../data/talk.ts';
import { compose, go } from '../../nav.ts';
import { cx, IconButton } from '../../parts/basics.tsx';
import { Symbol, type SymbolName } from '../../parts/icons.tsx';
import { Menu, MenuItem } from '../../parts/overlay.tsx';
import { EmojiTray } from '../../thread/Reactions.tsx';
import { around } from './camera.ts';
import { edit, lineUp, removeAndSay, tidyUp, toggleLock, toggleMark, type Line } from './commands.ts';
import { boxes, boxesOf, camera, desk, FILLS, isItem, isLocked, PENS, setDesk, THICK, thingOf } from './desk.ts';
import { GRIPS } from './hands/size.ts';
import { endsOf, LINE_THICK } from './lines.ts';
import { fontOf } from './looks.ts';
import { StickerTray } from './stickers.tsx';

const NONE: string[] = [];
const coloursOf = (kind?: ItemKind) =>
  kind === 'note' || kind === 'section' ? PAPERS : kind === 'draw' || kind === 'line' ? PENS : kind === 'shape' ? FILLS : NONE;
const FONTS = { 0: 'Fits by itself', 14: 'Small', 24: 'Medium', 40: 'Large', 64: 'Huge', 110: 'Giant' };
const GAP = 14;
const BAR = 48;

export function Picked({ ids, board, mayChange }: { ids: string[]; board: string; mayChange: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const ends = useRef<HTMLDivElement>(null);
  const things = ids.map(thingOf).filter((t) => !!t);
  const items = things.filter(isItem);
  const only = things.length === 1 ? things[0] : undefined;
  const item = only && isItem(only) ? only : undefined;
  const locked = ids.some(isLocked);
  const isLine = item?.kind === 'line';

  useLayoutEffect(() => {
    const all = boxesOf(ids);
    if (!all.length) return;
    const whole = around(all);
    const line = isLine && item && endsOf(item.from!, item.to!, new Map(boxes().map((b) => [b.id, b])));
    const follow = () => {
      const { zoom } = camera();
      const at = camera().toSurface(whole);
      const [w, h] = [whole.w * zoom, whole.h * zoom];
      const style = frame.current!.style;
      style.transform = `translate(${at.x}px, ${at.y}px)`;
      style.width = `${w}px`;
      style.height = `${h}px`;
      if (line)
        [...ends.current!.children].forEach((el, i) => {
          const end = camera().toSurface(line[i]!);
          (el as HTMLElement).style.transform = `translate(${end.x}px, ${end.y}px)`;
        });
      const el = bar.current;
      if (!el) return;
      const { clientWidth, clientHeight } = el.parentElement!;
      const half = el.offsetWidth / 2 + 8;
      const x = Math.min(clientWidth - half, Math.max(half + 64, at.x + w / 2));
      const above = at.y - BAR - GAP - (item?.kind === 'section' ? 0 : 6);
      const y = above > 8 ? above : Math.min(at.y + h + GAP + 14, clientHeight - 130);
      el.style.transform = `translate(calc(${Math.round(x)}px - 50%), ${Math.round(Math.max(8, y))}px)`;
    };
    follow();
    return camera().follow(follow);
  });

  const canSize = mayChange && !locked && items.length === things.length && !isLine;
  const canConnect = canSize && !!item && !item.turn && !['section', 'draw'].includes(item.kind);
  const sides = canSize && !!item && !item.turn && ['note', 'text', 'shape', 'section'].includes(item.kind);
  return (
    <>
      <div ref={frame} className={cx('picked', isLine && 'is-line', !!item?.turn && 'is-turned')}>
        {canSize &&
          GRIPS.filter((g) =>
            g === 'turn' ? item && item.kind !== 'section' : g.length === 2 || (sides && !(item.kind === 'text' && 'ns'.includes(g))),
          ).map((g) => <i key={g} data-grip={g} className="grip" />)}
        {canConnect && ['n', 'e', 's', 'w'].map((side) => <i key={side} data-dot={side} className="join" />)}
      </div>
      {isLine && mayChange && !locked && (
        <div ref={ends} className="ends">
          <i data-end="from" className="grip" />
          <i data-end="to" className="grip" />
        </div>
      )}
      <div ref={bar} className="chosen-bar glass own" role="toolbar" aria-label="What to do with it">
        {mayChange && locked && (
          <button type="button" className="ghost" onClick={toggleLock}>
            <Symbol name="lock" size={16} />
            Unlock
          </button>
        )}
        {mayChange && !locked && <Changes items={items} item={item} />}
        {only && !isItem(only) && (
          <button type="button" className="ghost" onClick={() => go(`notes/${only.id}`)}>
            Open
          </button>
        )}
        {item?.kind === 'card' && (
          <button type="button" className="ghost" onClick={() => go(item.t ?? 'tickets')}>
            Open ticket
          </button>
        )}
        {only && <MakeTicket text={isItem(only) ? only.text : `${only.title}\n${pageText(only)}`} />}
        {item && board !== MINE && !isLine && (
          <Menu className="ib" label="React" button={<Symbol name="smile" />} end>
            {(close) => <EmojiTray onPick={(e) => (react(item.id, e), close())} />}
          </Menu>
        )}
        {mayChange && !locked && <More />}
        {mayChange && !locked && <IconButton icon="trash" label="Delete" onClick={() => removeAndSay(ids)} />}
      </div>
    </>
  );
}

/** Everything about how it looks, for the kinds of things that are chosen. */
function Changes({ items, item }: { items: Item[]; item?: Item }) {
  const kind = items[0]?.kind;
  const colours = coloursOf(kind);
  const alike = items.filter((i) => coloursOf(i.kind) === colours).map((i) => i.id);
  const all = items.map((i) => i.id);
  const isLine = kind === 'line' && items.every((i) => i.kind === 'line');
  const written = items.filter((i) => ['note', 'text', 'shape'].includes(i.kind)).map((i) => i.id);
  const set = (ids: string[], change: Partial<Item>) => edit(ids, () => change);
  return (
    <>
      {colours.length > 0 && (
        <Menu className="ib" label="Colour" button={<span className="swatch still" style={{ background: colours[items[0]?.c ?? 0] }} />}>
          {(close) => (
            <div className="swatches">
              <Swatches of={colours} on={items[0]?.c ?? 0} onPick={(c) => (set(alike, { c }), close())} />
            </div>
          )}
        </Menu>
      )}
      {item?.kind === 'shape' && <ShapeMenu item={item} />}
      {item?.kind === 'sticker' && (
        <Menu className="ghost" label="Change the sticker" button="Change">
          {(close) => <StickerTray on={item.sticker} onPick={(sticker) => (set([item.id], { sticker }), close())} />}
        </Menu>
      )}
      {written.length > 0 && (
        <>
          <Menu className="ghost" label="Size of the words" button={<FontSize items={items} />}>
            {(close) => (
              <ul>
                {Object.entries(FONTS).map(([fs, name]) => (
                  <MenuItem key={fs} on={(items[0]?.fs ?? 0) === Number(fs)} onClick={() => (set(written, { fs: Number(fs) }), close())}>
                    {fs === '0' && items[0]?.kind === 'text' ? 'Usual' : name}
                  </MenuItem>
                ))}
              </ul>
            )}
          </Menu>
          <button
            type="button"
            className={cx('ib', items[0]?.mark?.includes('b') && 'on')}
            aria-label="Bold"
            title="Bold"
            onClick={() => toggleMark('b')}
          >
            <Symbol name="bold" size={18} />
          </button>
          <AlignMenu on={items[0]?.align} onPick={(align) => set(written, { align })} />
        </>
      )}
      {isLine && <LineMenu item={items[0]!} onSet={(change) => set(all, change)} />}
      {kind === 'draw' && <ThickMenu of={THICK[items[0]!.brush ?? 'pen']} on={items[0]!.thick} onPick={(thick) => set(all, { thick })} />}
      {items.length > 1 && <LineUpMenu />}
    </>
  );
}
const FontSize = ({ items }: { items: Item[] }) => <>{Math.round(fontOf(items[0]!)) || 'Size'}</>;

export const Swatches = ({ of, on, onPick }: { of: string[]; on: number; onPick: (i: number) => void }) =>
  of.map((c, i) => (
    <button
      type="button"
      key={c}
      className={cx('swatch', i === on && 'on')}
      style={{ background: c }}
      aria-label={`Colour ${i + 1}`}
      aria-pressed={i === on}
      onClick={() => onPick(i)}
    />
  ));
/** A few choices shown as symbols. */
export function Choices<T extends string>({
  of,
  on,
  onPick,
}: {
  of: { id: T; name: string; icon: SymbolName }[];
  on?: T;
  onPick: (id: T) => void;
}) {
  return of.map((o) => (
    <IconButton
      key={o.id}
      icon={o.icon}
      label={o.name}
      className={cx(o.id === on && 'on')}
      aria-pressed={o.id === on}
      onClick={() => onPick(o.id)}
    />
  ));
}
export const SHAPE_CHOICES = (
  [
    ['round', 'Rounded'],
    ['rect', 'Rectangle'],
    ['oval', 'Oval'],
    ['diamond', 'Diamond'],
    ['triangle', 'Triangle'],
    ['hexagon', 'Hexagon'],
    ['star', 'Star'],
    ['arrow', 'Arrow'],
    ['bubble', 'Speech bubble'],
  ] as const
).map(([id, name]) => ({ id, name, icon: `shape-${id}` as SymbolName }));
export const ROUTE_CHOICES = ROUTES.map((id) => ({
  id,
  name: { curve: 'Curved', straight: 'Straight', elbow: 'With corners' }[id],
  icon: `route-${id}` as SymbolName,
}));
const ShapeMenu = ({ item }: { item: Item }) => (
  <Menu className="ib" label="Shape" button={<Symbol name={`shape-${item.shape ?? 'round'}`} />}>
    {(close) => (
      <div className="choices">
        <Choices of={SHAPE_CHOICES} on={item.shape} onPick={(shape) => (edit([item.id], () => ({ shape })), close())} />
      </div>
    )}
  </Menu>
);
const ALIGN = (['left', 'center', 'right'] as const).map((id) => ({ id, name: `Words ${id}`, icon: `align-${id}` as SymbolName }));
const AlignMenu = ({ on, onPick }: { on?: Item['align']; onPick: (a: NonNullable<Item['align']>) => void }) => (
  <Menu className="ib" label="Where the words go" button={<Symbol name={`align-${on ?? 'center'}`} />}>
    {(close) => (
      <div className="choices">
        <Choices of={ALIGN} on={on} onPick={(a) => (onPick(a), close())} />
      </div>
    )}
  </Menu>
);
export const ThickMenu = ({ of, on, onPick }: { of: number[]; on?: number; onPick: (thick: number) => void }) => (
  <Menu className="ib" label="Thickness" button={<Symbol name="thickness" />}>
    {(close) => (
      <div className="choices">
        <Thicknesses of={of} on={on} onPick={(t) => (onPick(t), close())} />
      </div>
    )}
  </Menu>
);
export const Thicknesses = ({ of, on, onPick }: { of: number[]; on?: number; onPick: (thick: number) => void }) =>
  of.map((t, i) => (
    <button
      type="button"
      key={t}
      className={cx('ib', t === on && 'on')}
      aria-label={['Thin', 'Medium', 'Thick', 'Very thick'][i]}
      aria-pressed={t === on}
      onClick={() => onPick(t)}
    >
      <i className="thick" style={{ height: 3 + i * 4 }} />
    </button>
  ));
function LineMenu({ item, onSet }: { item: Item; onSet: (change: Partial<Item>) => void }) {
  const tips = item.tips ?? 1;
  return (
    <>
      <Menu className="ib" label="How it runs" button={<Symbol name={`route-${item.route ?? 'curve'}`} />}>
        {(close) => (
          <div className="choices">
            <Choices of={ROUTE_CHOICES} on={item.route ?? 'curve'} onPick={(route) => (onSet({ route }), close())} />
          </div>
        )}
      </Menu>
      <ThickMenu of={LINE_THICK} on={item.thick ?? 3} onPick={(thick) => onSet({ thick })} />
      <button type="button" className="ghost" onClick={() => onSet({ tips: (tips + 1) % 3 })}>
        {['No arrow', 'One arrow', 'Two arrows'][tips]}
      </button>
      <IconButton
        icon="dashes"
        label="Dashed"
        className={cx(item.dash && 'on')}
        aria-pressed={!!item.dash}
        onClick={() => onSet({ dash: !item.dash })}
      />
    </>
  );
}
const LINES: [Line, string][] = [
  ['left', 'Left edges'],
  ['middle', 'Middles, side to side'],
  ['right', 'Right edges'],
  ['top', 'Top edges'],
  ['centre', 'Middles, up and down'],
  ['bottom', 'Bottom edges'],
];
const LineUpMenu = () => (
  <Menu className="ghost" label="Line up" button="Line up">
    {(close) => (
      <ul>
        {LINES.map(([id, name]) => (
          <MenuItem key={id} onClick={() => (lineUp(id), close())}>
            {name}
          </MenuItem>
        ))}
        <MenuItem onClick={() => (tidyUp(), close())}>Tidy up in rows</MenuItem>
      </ul>
    )}
  </Menu>
);
function MakeTicket({ text = '' }: { text?: string }) {
  const mayAsk = useLevel('tickets') > 0;
  const [title = '', ...rest] = text.trim().split('\n');
  if (!mayAsk || !title) return null;
  return (
    <button
      type="button"
      className="ghost"
      onClick={() => compose({ kind: 'ticket', title: title.slice(0, 200), brief: rest.join('\n').trim() })}
    >
      Make ticket
    </button>
  );
}
/** Opens the same menu as a right click. */
function More() {
  const open = () => {
    const box = around(boxesOf(desk().chosen));
    const at = camera().toSurface({ x: box.x + box.w, y: box.y });
    setDesk({ menu: { x: at.x + 12, y: Math.max(12, at.y) } });
  };
  return <IconButton icon="more" label="More" onClick={open} />;
}
