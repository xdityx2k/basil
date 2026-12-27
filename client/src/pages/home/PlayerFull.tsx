// The record player on its own: everything on it can be touched, the crate is beside it, and the room takes the colours of the cover.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { play, putAway, setRoom, setVolume, step, toggle, useDeck, type DiscId, type RoomId } from '../../data/music.ts';
import { useBasil } from '../../data/store.ts';
import { leaveFull } from '../../nav.ts';
import { cx, IconButton } from '../../parts/basics.tsx';
import { Symbol, type SymbolName } from '../../parts/icons.tsx';
import { Controls } from './Player.tsx';
import { DISCS, discOf, SPOTIFY_COVER } from './records.tsx';
import { useSpotify } from './spotify.ts';
import { Turntable } from './Turntable.tsx';

const ROOMS: { id: RoomId; name: string; icon: SymbolName }[] = [
  { id: 'rain', name: 'Rain', icon: 'rain' },
  { id: 'waves', name: 'Waves', icon: 'waves' },
  { id: 'hush', name: 'Hush', icon: 'moon' },
];
const SPOTIFY_ROOM = ['#0a2213', '#1c8a48'];

export default function PlayerFull() {
  const { disc: id, spinning, down, volume, room, loading } = useDeck();
  const [isSpotify, setIsSpotify] = useState(false);
  const service = useBasil((s) => s.backend.spotify);
  const spotify = useSpotify(service, isSpotify);
  const disc = discOf(id);
  const [far, near] = isSpotify ? SPOTIFY_ROOM : disc.room;
  useKeys();
  const { track } = spotify;
  const canSteer = !!service?.steer;
  const put = (d: DiscId) => {
    setIsSpotify(false);
    play(d);
  };
  const toSpotify = () => {
    putAway();
    setIsSpotify(true);
  };
  const crate = useCrate(put);
  return (
    <div className={cx('player-full', crate.dragged && 'dragging')} style={{ '--far': far, '--near': near } as CSSProperties}>
      <div className="stage">
        <Turntable
          live
          label={isSpotify ? track?.cover ? <img src={track.cover} alt="" /> : SPOTIFY_COVER : disc.cover}
          other={isSpotify ? { on: !!track?.playing } : undefined}
        />
        <div className="mix">
          <div className="playing">
            <span className="grow">
              <b className="one">{isSpotify ? (track?.name ?? 'Spotify') : disc.name}</b>
              <span className="mut one">
                {isSpotify
                  ? (track?.by ?? (service ? 'Nothing is playing' : 'Not connected yet'))
                  : loading
                    ? 'Taking it out of its sleeve'
                    : disc.about}
              </span>
            </span>
            {!isSpotify && <Controls on={spinning && down} onPlay={toggle} onStep={step} />}
            {isSpotify && canSteer && (
              <Controls
                on={!!track?.playing}
                onPlay={() => void spotify.run(track?.playing ? 'pause' : 'play')}
                onStep={(n) => void spotify.run(n < 0 ? 'previous' : 'next')}
              />
            )}
            {isSpotify && !canSteer && track?.url && <Open url={track.url} />}
          </div>
          {isSpotify ? (
            <SpotifyFinder {...spotify} />
          ) : (
            <>
              <Slider name="Volume" icon="volume" value={volume} onChange={setVolume} />
              <h3>In the room</h3>
              {ROOMS.map((r) => (
                <Slider key={r.id} name={r.name} icon={r.icon} value={room[r.id]} onChange={(v) => setRoom(r.id, v)} />
              ))}
              <p className="mut">Drag the record to scratch it, or the needle to anywhere on it.</p>
            </>
          )}
        </div>
      </div>
      <ul className="crate">
        {DISCS.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              className={cx('sleeve', !isSpotify && d.id === id && 'on', crate.dragged === d.id && 'gone')}
              aria-label={`Play ${d.name}`}
              {...crate.grip(d.id)}
            >
              <i className="vinyl" />
              <span>{d.cover}</span>
            </button>
            <span className="one">{d.name}</span>
          </li>
        ))}
        <li>
          <button type="button" className={cx('sleeve', isSpotify && 'on')} aria-label="Spotify" onClick={toSpotify}>
            <i className="vinyl" />
            <span>{SPOTIFY_COVER}</span>
          </button>
          <span className="one">Spotify</span>
        </li>
      </ul>
      {crate.dragged && (
        <span className="flying" ref={crate.flying}>
          {discOf(crate.dragged).cover}
        </span>
      )}
      <IconButton icon="x" className="leave" label="Close" onClick={leaveFull} />
    </div>
  );
}

const Slider = ({ name, icon, value, onChange }: { name: string; icon: SymbolName; value: number; onChange: (v: number) => void }) => (
  <label className={cx('slide', !value && 'off')} style={{ '--at': value } as CSSProperties}>
    <Symbol name={icon} size={18} />
    <input type="range" min={0} max={1} step={0.01} value={value} aria-label={name} onChange={(e) => onChange(+e.target.value)} />
    <span>{name}</span>
  </label>
);

function useKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest('input, button')) return;
      const does: Record<string, () => void> = { ' ': toggle, ArrowRight: () => step(1), ArrowLeft: () => step(-1) };
      if (!does[e.key]) return;
      e.preventDefault();
      does[e.key]!();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}

const DRAG = 6;
/** Records can be clicked, or taken out of the crate and dropped on the player. */
function useCrate(put: (d: DiscId) => void) {
  const [dragged, setDragged] = useState<DiscId>();
  const flying = useRef<HTMLSpanElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const move = (e: PointerEvent) => flying.current && (flying.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`);
  const grip = (id: DiscId) => ({
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button) return;
      from.current = { x: e.clientX, y: e.clientY };
      if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const f = from.current;
      if (!f || e.pointerType !== 'mouse') return;
      if (!dragged && Math.hypot(e.clientX - f.x, e.clientY - f.y) > DRAG) setDragged(id);
      move(e);
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      from.current = null;
      if (!dragged) return;
      setDragged(undefined);
      const onDeck = document.elementsFromPoint(e.clientX, e.clientY).some((x) => x.closest('.deck'));
      if (onDeck) put(id);
    },
    onPointerCancel() {
      from.current = null;
      setDragged(undefined);
    },
    onClick() {
      if (!dragged) put(id);
    },
  });
  return { dragged, flying, grip };
}

function SpotifyFinder({ found, says, pick, search }: ReturnType<typeof useSpotify>) {
  const service = useBasil((s) => s.backend.spotify);
  if (!service) return <p className="mut">Your engineers can switch it on with a Spotify app id.</p>;
  if (service.signIn)
    return (
      <a className="btn pri" href={service.signIn}>
        Connect Spotify
      </a>
    );
  return (
    <>
      <form
        className="find in"
        onSubmit={(e) => {
          e.preventDefault();
          search(String(new FormData(e.currentTarget).get('words')).trim());
        }}
      >
        <Symbol name="search" size={16} />
        <input name="words" placeholder="Find a song or a mood" aria-label="Search Spotify" enterKeyHint="search" autoComplete="off" />
      </form>
      {found && (
        <ul className="found">
          {found.map((t) => (
            <li key={t.uri}>
              <button type="button" className="line" onClick={() => pick(t)}>
                <span className="grow one">{t.name}</span>
                <span className="mut one">{t.by}</span>
              </button>
              {!service.steer && t.url && <Open url={t.url} />}
            </li>
          ))}
        </ul>
      )}
      <p className="mut" role="status">
        {says || (!service.steer && 'Songs open in Spotify. Playing them right here needs the hosted Basil and Spotify Premium.')}
      </p>
    </>
  );
}
const Open = ({ url }: { url: string }) => (
  <a className="ib" href={url} target="_blank" rel="noreferrer" aria-label="Open in Spotify" title="Open in Spotify">
    <Symbol name="out" size={17} />
  </a>
);
