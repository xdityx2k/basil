// Who can open a board, and what they can do there.
import type { BoardAccess, BoardDoc, Who } from '../../../../shared/model.ts';
import { addBoard, change, itemsOn, MINE, onBoard, pagesOn, saveBoard } from '../../data/board.ts';
import { usePerson } from '../../data/people.ts';
import { useBasil } from '../../data/store.ts';
import { go, toast } from '../../nav.ts';
import { Avatar } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { Menu, MenuItem, Sheet } from '../../parts/overlay.tsx';

const NAMED = [
  { id: 'edit', name: 'Can edit' },
  { id: 'comment', name: 'Can comment' },
  { id: 'view', name: 'Can view' },
] as const;
const TEAM = [...NAMED, { id: 'none', name: 'No access' }] as const;

interface ShareProps {
  board?: BoardDoc;
  mayChange: boolean;
  onClose: () => void;
}
export function ShareBoard({ board, mayChange, onClose }: ShareProps) {
  return (
    <Sheet label="Share this board" className="share" onClose={onClose}>
      <h2>Share {board ? `“${board.name}”` : 'your board'}</h2>
      {board ? <Access board={board} mayChange={mayChange} /> : <OnlyMine onClose={onClose} />}
      <div className="row foot-r">
        {board && <CopyLink board={board} />}
        <span className="grow" />
        <button type="button" className="btn pri" data-first onClick={onClose}>
          Done
        </button>
      </div>
    </Sheet>
  );
}

function Access({ board, mayChange }: { board: BoardDoc; mayChange: boolean }) {
  const everyone = useBasil((s) => s.people).filter((p) => !p.off);
  const kind = useBasil((s) => s.backend.kind);
  const person = usePerson();
  const named = Object.entries(board.people ?? {});
  const others = everyone.filter((p) => p.id !== board.by && !board.people?.[p.id]);
  const set = (who: Who, access?: (typeof NAMED)[number]['id']) => {
    const { [who]: _, ...rest } = board.people ?? {};
    saveBoard(board, { people: access ? { ...rest, [who]: access } : rest });
  };
  return (
    <>
      {mayChange && (
        <Menu className="btn big wide-b" label="Add a person" button="Add a person">
          {(close) => (
            <ul className="scr">
              {others.map((p) => (
                <MenuItem key={p.id} onClick={() => (set(p.id, 'edit'), close())}>
                  <Avatar who={p.id} size={22} />
                  {person(p.id).name}
                </MenuItem>
              ))}
              {!others.length && <li className="mut none-yet">Everyone in Basil is already here</li>}
              <MenuItem onClick={() => (close(), go('settings/people'))}>
                <Symbol name="plus" size={16} />
                Invite someone new
              </MenuItem>
            </ul>
          )}
        </Menu>
      )}
      <ul className="who-can">
        <li>
          <span className="round">
            <Symbol name="people" size={18} />
          </span>
          <span className="grow">
            <b>Everyone on the team</b>
          </span>
          <AccessMenu value={board.open} options={TEAM} disabled={!mayChange} onChange={(open) => saveBoard(board, { open })} />
        </li>
        {board.by && (
          <li>
            <Avatar who={board.by} size={34} />
            <b className="grow">{person(board.by).name}</b>
            <span className="mut">Owner</span>
          </li>
        )}
        {named.map(([who, access]) => (
          <li key={who}>
            <Avatar who={who} size={34} />
            <b className="grow">{person(who).name}</b>
            <AccessMenu
              value={access}
              options={NAMED}
              disabled={!mayChange}
              onChange={(next) => set(who, next)}
              onRemove={() => set(who)}
            />
          </li>
        ))}
      </ul>
      {kind === 'claude' && (
        <p className="mut">On this link, access changes what Basil shows people. On your own server, the server enforces it too.</p>
      )}
    </>
  );
}
interface AccessProps<T extends BoardAccess> {
  value: T;
  options: readonly { id: T; name: string }[];
  onChange: (v: T) => void;
  onRemove?: () => void;
  disabled?: boolean;
}
const AccessMenu = <T extends BoardAccess>({ value, options, onChange, onRemove, disabled }: AccessProps<T>) => (
  <Menu
    end
    className="chip"
    disabled={disabled}
    label={options.find((o) => o.id === value)?.name}
    button={
      <>
        {options.find((o) => o.id === value)?.name}
        <Symbol name="down" size={14} />
      </>
    }
  >
    {(close) => (
      <ul>
        {options.map((o) => (
          <MenuItem key={o.id} on={o.id === value} onClick={() => (onChange(o.id), close())}>
            {o.name}
          </MenuItem>
        ))}
        {onRemove && (
          <MenuItem red onClick={() => (onRemove(), close())}>
            Remove
          </MenuItem>
        )}
      </ul>
    )}
  </Menu>
);

/** Only a server has an address of its own that opens a board directly. */
function CopyLink({ board }: { board: BoardDoc }) {
  const onServer = useBasil((s) => s.backend.kind === 'server');
  if (!onServer) return null;
  const copy = () =>
    navigator.clipboard.writeText(`${location.origin}/#notes/${board.id}`).then(
      () => toast('Link copied'),
      () => toast('Copying is blocked here. Copy the address of this page instead.'),
    );
  return (
    <button type="button" className="btn" onClick={copy}>
      <Symbol name="link" size={16} />
      Copy link
    </button>
  );
}

/** Your own board is kept with your private things, so sharing it means moving what is on it to a shared one. */
function OnlyMine({ onClose }: { onClose: () => void }) {
  const name = usePerson()(useBasil((s) => s.me)).first;
  const share = () => {
    const [items, pages] = [itemsOn(MINE), pagesOn(MINE)];
    const board = addBoard({ name: `${name}’s board` });
    change(
      [...items, ...pages].flatMap((t) => [
        { board: MINE, id: t.id, from: t, to: null },
        { board: board.id, id: t.id, from: null, to: { ...t, ...onBoard(board.id) } },
      ]),
    );
    onClose();
    go(`notes/${board.id}`);
    toast('Shared. Your own board is empty again.');
  };
  return (
    <>
      <p className="mut">Only you can open this one. Sharing moves everything on it to a new board, where you choose who can see it.</p>
      <button type="button" className="btn big" onClick={share}>
        Move it to a shared board
      </button>
    </>
  );
}
