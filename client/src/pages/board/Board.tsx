// Boards that work like a whiteboard on a wall. Without a place in the address you see all of them; otherwise one is open.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { mayTalkOn, TEAM_BOARD, type BoardDoc } from '../../../../shared/model.ts';
import { boardWith, MINE, placePages, saveBoard, useBoards, useThings } from '../../data/board.ts';
import { useActor, useBasil } from '../../data/store.ts';
import { go, useRoute } from '../../nav.ts';
import { useOpenApp } from '../../where.ts';
import { Bar, cx } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { Editable } from '../../parts/text.tsx';
import { NoteEditor } from '../NoteEditor.tsx';
import { BoardList } from './BoardList.tsx';
import { BoardMenu } from './BoardMenu.tsx';
import { Cursors, People, useCompany, type BoardCompany } from './Company.tsx';
import { boxes, camera, cameraOf, layOutSheet, lookAt, openBoard, useDesk, type Rights } from './desk.ts';
import { Find } from './Find.tsx';
import { listen } from './hands/listen.ts';
import { addPicture, usePaste } from './input.ts';
import { useKeys } from './keys.ts';
import { drawLines } from './lines.ts';
import { Picked } from './Picked.tsx';
import { Pins } from './Pins.tsx';
import { ShareBoard } from './ShareBoard.tsx';
import { Shortcuts } from './Shortcuts.tsx';
import { Page, Thing } from './Things.tsx';
import { Tools } from './Tools.tsx';
import { WayBack, Zoom } from './Zoom.tsx';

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
  const me = useActor();
  const change = level === 2;
  const talk = !board || mayTalkOn(me, board);
  const may = useMemo(() => ({ change, talk }), [change, talk]);
  const page = useThings(id).pages.find((n) => n.id === thing);
  const [sharing, setSharing] = useState(false);
  const { finding, help } = useDesk();
  const company = useCompany(id, on);
  useEffect(() => {
    if (thing) lookAt(thing);
  }, [thing]);
  return (
    <>
      <Bar
        onBack={() => go('notes')}
        start={
          board && change && board.id !== TEAM_BOARD.id ? (
            <Editable className="b-name" label="Board name" value={board.name} onSave={(name) => saveBoard(board, { name })} />
          ) : (
            <h1>{board?.name ?? 'My board'}</h1>
          )
        }
      >
        {!change && <span className="chip still">{talk ? 'You can comment' : 'You can view'}</span>}
        <People company={company} />
        <button type="button" className="btn pri" onClick={() => setSharing(true)}>
          <Symbol name={board ? 'people' : 'lock'} size={16} />
          Share
        </button>
      </Bar>
      <div className="wall">
        <Surface key={id} board={id} may={may} on={on} company={company} />
        <Tools board={id} may={may} />
        <WayBack key={`back-${id}`} board={id} />
        {finding && <Find board={id} />}
        <Zoom board={id} mayChange={change} />
        {page && (
          <aside className="drawer">
            <NoteEditor key={page.id} note={page} mine={id === MINE} mayChange={change} onClose={() => go(`notes/${id}`)} />
          </aside>
        )}
      </div>
      {sharing && <ShareBoard board={board} mayChange={change} onClose={() => setSharing(false)} />}
      {help && on && <Shortcuts />}
    </>
  );
}

interface SurfaceProps {
  board: string;
  may: Rights;
  on: boolean;
  company: BoardCompany;
}
const SIDES = ['left', 'right', 'above', 'below'];
function Surface({ board, may, on, company }: SurfaceProps) {
  const things = useThings(board);
  const { items } = things;
  const pages = placePages(things.pages);
  const { tool, chosen, editing, grid } = useDesk();
  const surface = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const across = useRef<HTMLDivElement>(null);
  const down = useRef<HTMLDivElement>(null);
  const isEmpty = !items.length && !pages.length;

  useLayoutEffect(() => {
    openBoard(board, may);
    layOutSheet();
    const view = cameraOf(board);
    const beyond = [...surface.current!.querySelectorAll<HTMLElement>('.beyond')];
    view.attach({ surface: surface.current!, world: world.current!, dots: dots.current!, beyond });
    if (view.placed) return;
    if (isEmpty) view.goTo({ x: 0, y: 0, zoom: 1 }, false);
    else view.fit(boxes());
  }, [board, may, isEmpty]);
  // Once everything has its place, connectors find what they hold on to, and the sheet grows if it has to.
  useLayoutEffect(() => {
    drawLines();
    layOutSheet();
  }, [things]);
  useEffect(
    () => listen({ surface: surface.current!, frame: frame.current!, line: line.current!, across: across.current!, down: down.current! }),
    [],
  );
  useKeys(on);
  usePaste(on);

  return (
    <div
      ref={surface}
      className={cx('surface', `t-${tool}`)}
      onPointerMove={(e) => company.point(camera().toWorld(e.clientX, e.clientY))}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const at = camera().toWorld(e.clientX, e.clientY);
        if (may.change) for (const f of e.dataTransfer.files) void addPicture(f, at);
      }}
    >
      <div ref={dots} className="paper-dots" hidden={!grid} />
      {SIDES.map((side) => (
        <div key={side} className={`beyond ${side}`} hidden />
      ))}
      <div ref={world} className="world">
        {pages.map((p) => (
          <Page key={p.note.id} {...p} chosen={chosen.includes(p.note.id)} />
        ))}
        {items.map(
          (i) =>
            i.kind !== 'comment' && (
              <Thing key={i.id} item={i} chosen={chosen.includes(i.id)} editing={editing === i.id} shared={board !== MINE} />
            ),
        )}
        <svg className="drawing">
          <path ref={line} className="ink" stroke="#1d1d1f" />
        </svg>
        <Cursors peers={company.peers} />
      </div>
      {isEmpty && (
        <p className="blank-wall">
          {may.change ? 'Double-click anywhere for a post-it. Press ? for every shortcut.' : 'Nothing here yet.'}
        </p>
      )}
      <div ref={frame} className="frame" />
      <div ref={across} className="guide across" />
      <div ref={down} className="guide down" />
      <Pins items={items} may={may} />
      {chosen.length > 0 && !editing && <Picked ids={chosen} board={board} mayChange={may.change} />}
      <BoardMenu board={board} />
    </div>
  );
}
