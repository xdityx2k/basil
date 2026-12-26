// The other people on a board: their faces at the top, and their pointers where they are.
import { useEffect, useRef, useState } from 'react';
import { MINE } from '../../data/board.ts';
import { usePerson } from '../../data/people.ts';
import { useBasil, type Company, type Peer } from '../../data/store.ts';
import { toast } from '../../nav.ts';
import { Avatar, cx } from '../../parts/basics.tsx';
import { cameraOf, setDesk, useDesk } from './desk.ts';
import type { Spot } from './camera.ts';

export function useCompany(board: string, on: boolean) {
  const join = useBasil((s) => s.backend.company);
  const following = useDesk((s) => s.following);
  const [peers, setPeers] = useState<Peer[]>([]);
  const company = useRef<Company>(null);
  useEffect(() => {
    if (!join || !on || board === MINE) return;
    const camera = cameraOf(board);
    const joined = join(board, setPeers);
    company.current = joined;
    const tellView = () => joined.tell({ view: camera.view });
    tellView();
    const stop = camera.follow(tellView);
    return () => {
      stop();
      joined.leave();
      company.current = null;
      setPeers([]);
    };
  }, [join, board, on]);
  const view = peers.find((p) => p.key === following)?.view;
  useEffect(() => {
    if (view) cameraOf(board).goTo(view);
  }, [board, view]);
  return { peers, point: ({ x, y }: Spot) => company.current?.tell({ x: Math.round(x), y: Math.round(y) }) };
}

/** Press a face to see what they see, until you move the board yourself. */
export function People({ peers }: { peers: Peer[] }) {
  const person = usePerson();
  const following = useDesk((s) => s.following);
  const follow = (p: Peer) => {
    const next = following === p.key ? '' : p.key;
    setDesk({ following: next });
    if (next) toast(`Following ${person(p.who).first}`);
  };
  return (
    <span className="here">
      {peers.slice(0, 6).map((p) => (
        <button
          type="button"
          key={p.key}
          className={cx(following === p.key && 'on')}
          aria-label={`See what ${person(p.who).first} sees`}
          title={`See what ${person(p.who).first} sees`}
          aria-pressed={following === p.key}
          onClick={() => follow(p)}
        >
          <Avatar who={p.who} size={28} />
        </button>
      ))}
      {peers.length > 6 && <span className="mut">+{peers.length - 6}</span>}
    </span>
  );
}

export function Cursors({ peers }: { peers: Peer[] }) {
  const person = usePerson();
  return peers.map(
    (p) =>
      p.x != null &&
      p.y != null && (
        <div key={p.key} className="peer" style={{ transform: `translate(${p.x}px, ${p.y}px)`, '--tint': person(p.who).tint } as object}>
          <span>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 2.5 17 8.6l-5.9 2.1-2.3 6z" fill="var(--tint)" stroke="#1d1d1f" strokeWidth="1.3" strokeLinejoin="round" />
            </svg>
            <b>{person(p.who).first}</b>
          </span>
        </div>
      ),
  );
}
