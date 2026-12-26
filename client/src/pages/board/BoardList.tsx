// Every board you can open, as small pictures of themselves.
import { useState } from 'react';
import { TEAM_BOARD, type BoardDoc } from '../../../../shared/model.ts';
import { MINE, removeBoard, useBoards, useThings } from '../../data/board.ts';
import { usePerson } from '../../data/people.ts';
import { useBasil, useLevel } from '../../data/store.ts';
import { when } from '../../data/time.ts';
import { go, press, toast } from '../../nav.ts';
import { Avatars, Bar, plural } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { Dots, Menu, MenuItem } from '../../parts/overlay.tsx';
import { ShareBoard } from './ShareBoard.tsx';
import { BoardSketch } from './Sketch.tsx';
import { makeFrom, TEMPLATES } from './templates.ts';

export function BoardList({ boards, missing }: { boards: ReturnType<typeof useBoards>; missing: boolean }) {
  const mayMake = useLevel('board') === 2;
  const [sharing, setSharing] = useState<BoardDoc>();
  return (
    <>
      <Bar title="Boards" />
      <div className="body">
        <div className="page wide">
          {missing && <p className="empty">That board isn’t here, or it isn’t shared with you.</p>}
          {mayMake && (
            <div className="starts">
              {TEMPLATES.map((t) => (
                <button type="button" key={t.id} onClick={() => go(`notes/${makeFrom(t).id}`)}>
                  <Symbol name={t.id === 'blank' ? 'plus' : t.id === 'retro' ? 'refresh' : 'chat'} size={20} />
                  <span>
                    <b>{t.name}</b>
                    <span className="mut">{t.about}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="walls">
            <BoardCard />
            {boards.map(({ board, level }) => (
              <BoardCard key={board.id} board={board} mayShare={level === 2} onShare={() => setSharing(board)} />
            ))}
          </div>
        </div>
      </div>
      {sharing && (
        <ShareBoard board={boards.find((b) => b.board.id === sharing.id)?.board} mayChange onClose={() => setSharing(undefined)} />
      )}
    </>
  );
}

function BoardCard({ board, mayShare, onShare }: { board?: BoardDoc; mayShare?: boolean; onShare?: () => void }) {
  const id = board?.id ?? MINE;
  const { items, pages } = useThings(id);
  const { me, admin } = useBasil();
  const person = usePerson();
  const newest = [...items.map((i) => i.at), ...pages.map((p) => p.up)].sort().at(-1);
  const makers = [...new Set(items.map((i) => person(i.by ?? '').id))].filter(Boolean);
  const count = items.length + pages.length;
  const mayDelete = board && board.id !== TEAM_BOARD.id && (admin || board.by === me);
  return (
    <div className="wallcard">
      <button type="button" {...press(() => go(`notes/${id}`))}>
        <BoardSketch board={id} />
        <span className="cap">
          <b>{board?.name ?? 'My board'}</b>
          <span className="mut">
            {!board && (
              <>
                <Symbol name="lock" size={13} /> Only you,{' '}
              </>
            )}
            {count ? `${plural(count, 'thing')}, ${when(newest)}` : 'Empty'}
          </span>
        </span>
      </button>
      <span className="row tight">
        {board && <Avatars who={makers} size={24} most={4} />}
        {(mayShare || mayDelete) && (
          <Menu className="ib" label={`More for ${board!.name}`} end button={<Dots />}>
            {(close) => (
              <ul>
                {mayShare && <MenuItem onClick={() => (close(), onShare!())}>Share</MenuItem>}
                {mayDelete && (
                  <MenuItem red onClick={() => toast(`${board.name} deleted`, 'Undo', removeBoard(board))}>
                    Delete board
                  </MenuItem>
                )}
              </ul>
            )}
          </Menu>
        )}
      </span>
    </div>
  );
}
