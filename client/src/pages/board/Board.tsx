// Boards that work like a whiteboard on a wall. Without a place in the address you see all of them; otherwise one is open.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TEAM_BOARD, type BoardDoc } from '../../../../shared/model.ts';
import { boardWith, MINE, placePages, saveBoard, useBoards, useThings } from '../../data/board.ts';
import { useBasil } from '../../data/store.ts';
import { go, useRoute } from '../../nav.ts';
import { useOpenApp } from '../../where.ts';
import { Bar, cx } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { Editable } from '../../parts/text.tsx';
import { NoteEditor } from '../NoteEditor.tsx';
import { BoardList } from './BoardList.tsx';
import { ChosenBar } from './ChosenBar.tsx';
import { Cursors, People, useCompany } from './Company.tsx';
import { boxes, camera, cameraOf, lookAt, openBoard, PENS, useDesk } from './desk.ts';
import { listen } from './gestures.ts';
import { addPicture, useKeys, usePaste } from './input.ts';
import { drawLines } from './lines.ts';
import { ShareBoard } from './ShareBoard.tsx';
import { Page, Thing } from './Things.tsx';
import { Tools } from './Tools.tsx';
import { Zoom } from './Zoom.tsx';

/** The place in the address is a board, or something on one: a page opens beside its board, anything else is looked at. */
export default function Boards() {
  const place = useRoute().rest;
  // It listens to the keyboard only while it is on screen.
  const on = useOpenApp() === 'notes';
  const boards = useBoards();
  // Null until it has arrived, which can be a moment after the board opens.
  const holder = useBasil(() => (place ? boardWith(place) : null));
  const known = place === MINE || boards.some((b) => b.board.id === place);
  const id = known ? place : holder;
  const open = boards.find((b) => b.board.id === id);
  if (id === MINE) return <OpenBoard key={MINE} level={2} thing={known ? '' : place} on={on} />;
  if (open) return <OpenBoard key={open.board.id} board={open.board} level={open.level} thing={known ? '' : place} on={on} />;
  return <BoardList boards={boards} missing={!!place} />;
}

interface OpenProps {
  /** Missing for your own. */
  board?: BoardDoc;
  level: number;
  thing: string;
  on: boolean;
}
function OpenBoard({ board, level, thing, on }: OpenProps) {
  const id = board?.id ?? MINE;
  const mayChange = level === 2;
  const page = useThings(id).pages.find((n) => n.id === thing);
  const [sharing, setSharing] = useState(false);
  const company = useCompany(id, on);
  useEffect(() => {
    if (thing) lookAt(thing);
  }, [thing]);
  return (
    <>
      <Bar
        onBack={() => go('notes')}
        start={
          board && mayChange && board.id !== TEAM_BOARD.id ? (
            <Editable className="b-name" label="Board name" value={board.name} onSave={(name) => saveBoard(board, { name })} />
          ) : (
            <h1>{board?.name ?? 'My board'}</h1>
          )
        }
      >
        <People peers={company.peers} />
        <button type="button" className="btn pri" onClick={() => setSharing(true)}>
          <Symbol name={board ? 'people' : 'lock'} size={16} />
          Share
        </button>
      </Bar>
      <div className="wall">
        <Surface key={id} board={id} mayChange={mayChange} on={on} company={company} />
        {mayChange && <Tools board={id} />}
        <Zoom board={id} mayChange={mayChange} />
        {page && (
          <aside className="drawer">
            <NoteEditor key={page.id} note={page} mine={id === MINE} mayChange={mayChange} onClose={() => go(`notes/${id}`)} />
          </aside>
        )}
      </div>
      {sharing && <ShareBoard board={board} mayChange={mayChange} onClose={() => setSharing(false)} />}
    </>
  );
}

interface SurfaceProps {
  board: string;
  mayChange: boolean;
  on: boolean;
  company: ReturnType<typeof useCompany>;
}
function Surface({ board, mayChange, on, company }: SurfaceProps) {
  const things = useThings(board);
  const { items } = things;
  const pages = placePages(things.pages);
  const { tool, ink, chosen, editing } = useDesk();
  const surface = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const across = useRef<HTMLDivElement>(null);
  const down = useRef<HTMLDivElement>(null);
  const isEmpty = !items.length && !pages.length;

  useLayoutEffect(() => {
    openBoard(board);
    const view = cameraOf(board);
    view.attach(surface.current!, world.current!);
    if (!view.placed) view.fit(boxes());
  }, [board, isEmpty]);
  // Connectors are drawn once everything they hold on to has its place.
  useLayoutEffect(() => drawLines());
  useEffect(
    () =>
      listen(
        { surface: surface.current!, frame: frame.current!, line: line.current!, across: across.current!, down: down.current! },
        mayChange,
      ),
    [mayChange],
  );
  useKeys(on, mayChange);
  usePaste(on, mayChange);

  return (
    <div
      ref={surface}
      className={cx('surface', `t-${tool}`)}
      onPointerMove={(e) => company.point(camera().toWorld(e.clientX, e.clientY))}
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
            signed={board !== MINE}
            grip={mayChange && chosen.length === 1 && chosen[0] === i.id}
          />
        ))}
        <svg className="drawing">
          <path ref={line} className="ink" stroke={PENS[ink]} />
        </svg>
        <Cursors peers={company.peers} />
      </div>
      {isEmpty && (
        <p className="blank-wall">{mayChange ? 'Double-click anywhere for a post-it. Drag to move around.' : 'Nothing here yet.'}</p>
      )}
      <div ref={frame} className="frame" />
      <div ref={across} className="guide across" />
      <div ref={down} className="guide down" />
      {mayChange && chosen.length > 0 && !editing && <ChosenBar ids={chosen} board={board} />}
    </div>
  );
}
