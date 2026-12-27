// The record player on its own: everything on it can be touched, the crate is beside it, and the room takes the colours of the cover.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ALBUMS, albumOf, lengthOf } from '../../data/library.ts';
import { play, putAway, setRoom, setVolume, step, toggle, useDeck, type RoomId } from '../../data/music.ts';
import { useBasil } from '../../data/store.ts';
import { leaveFull } from '../../nav.ts';
import { cx, IconButton } from '../../parts/basics.tsx';
import { Symbol, type SymbolName } from '../../parts/icons.tsx';
import { Controls, Cover, Label } from './Player.tsx';
import { useSpotify } from './spotify.ts';
import { Turntable } from './Turntable.tsx';

const ROOMS: { id: RoomId; name: string; icon: SymbolName }[] = [
  { id: 'rain', name: 'Rain', icon: 'rain' },
  { id: 'waves', name: 'Waves', icon: 'waves' },
  { id: 'hush', name: 'Hush', icon: 'moon' },
];
const SPOTIFY_ROOM = ['#0a2213', '#1c8a48'];

const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

export default function PlayerFull() {
  const { album: id, song, spinning, down, volume, room, loading } = useDeck();
  const [isSpotify, setIsSpotify] = useState(false);
  const service = useBasil((s) => s.backend.spotify);
  const spotify = useSpotify(service, isSpotify);
  const album = albumOf(id);
  const [far, near] = isSpotify ? SPOTIFY_ROOM : album.room;
  useKeys();
  const { track } = spotify;
  const canSteer = !!service?.steer;
  const put = (a: string) => {
    setIsSpotify(false);
    play(a);
  };
  const toSpotify = () => {
    putAway();
    setIsSpotify(true);
  };
  const crate = useCrate(put);
  const theirs = track?.cover ? <img src={track.cover} alt="" /> : <SpotifySleeve />;
  return (
    <div className={cx('player-full', crate.dragged && 'dragging')} style={{ '--far': far, '--near': near } as CSSProperties}>
      <div className="stage">
        <Turntable
          live
          cover={isSpotify ? theirs : <Cover id={id} />}
          label={isSpotify ? theirs : <Label id={id} />}
          other={isSpotify ? { on: !!track?.playing } : undefined}
        />
        <div className="mix">
          <header>
            <p className="mut">{isSpotify ? 'From' : album.kind}</p>
            <h2>{isSpotify ? 'Spotify' : album.name}</h2>
            <p className="mut">{isSpotify ? (service ? 'Whatever you play there' : 'Not connected yet') : album.by}</p>
          </header>
          {isSpotify ? (
            <>
              <div className="playing">
                <span className="grow">
                  <b className="one">{track?.name ?? 'Nothing is playing'}</b>
                  <span className="mut one">{track?.by}</span>
                </span>
                {canSteer && (
                  <Controls
                    on={!!track?.playing}
                    onPlay={() => void spotify.run(track?.playing ? 'pause' : 'play')}
                    onStep={(n) => void spotify.run(n < 0 ? 'previous' : 'next')}
                  />
                )}
                {!canSteer && track?.url && <Open url={track.url} />}
              </div>
              <SpotifyFinder {...spotify} />
            </>
          ) : (
            <>
              <ol className="songs">
                {album.songs.map((s, i) => (
                  <li key={s.id}>
                    <button type="button" className={cx(i === song && down && 'on')} onClick={() => play(id, i)}>
                      <span className="num">{i === song && down ? <Bars on={spinning && !loading} /> : i + 1}</span>
                      <span className="grow one">
                        {s.name}
                        {s.by && <span className="mut"> {s.by}</span>}
                      </span>
                      <span className="mut num">{minutes(lengthOf(s))}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <div className="playing steer">
                <Controls on={spinning && down} onPlay={toggle} onStep={step} />
              </div>
              <Slider name="Volume" icon="volume" value={volume} onChange={setVolume} />
              <div className="rooms">
                {ROOMS.map((r) => (
                  <Slider key={r.id} name={r.name} icon={r.icon} value={room[r.id]} onChange={(v) => setRoom(r.id, v)} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <ul className="crate">
        {ALBUMS.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              className={cx('sleeve', !isSpotify && a.id === id && 'on', crate.dragged === a.id && 'gone')}
              aria-label={`Play ${a.name}, ${a.kind}`}
              {...crate.grip(a.id)}
            >
              <i className="vinyl" />
              <span>
                <Cover id={a.id} small />
              </span>
            </button>
            <span className="one">{a.kind}</span>
          </li>
        ))}
        <li>
          <button type="button" className={cx('sleeve', isSpotify && 'on')} aria-label="Spotify" onClick={toSpotify}>
            <i className="vinyl" />
            <span>
              <SpotifySleeve />
            </span>
          </button>
          <span className="one">Spotify</span>
        </li>
      </ul>
      {crate.dragged && (
        <span className="flying" ref={crate.flying}>
          <Cover id={crate.dragged} small />
        </span>
      )}
      <IconButton icon="x" className="leave" label="Close" onClick={leaveFull} />
    </div>
  );
}

const SpotifySleeve = () => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" fill="#1ed760" />
    {[0, 1, 2].map((i) => (
      <path
        key={i}
        d={`M${24 + i * 3.5} ${39 + i * 14}q${27 - i * 3} ${-10 + i * 1.5} ${52 - i * 7} ${4 - i * 0.4}`}
        fill="none"
        stroke="#0b2b16"
        strokeWidth={8 - i * 1.2}
        strokeLinecap="round"
      />
    ))}
  </svg>
);
const Bars = ({ on }: { on: boolean }) => (
  <i className={cx('bars', on && 'on')} aria-label="Playing">
    <i />
    <i />
    <i />
  </i>
);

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
function useCrate(put: (d: string) => void) {
  const [dragged, setDragged] = useState<string>();
  const flying = useRef<HTMLSpanElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const move = (e: PointerEvent) => flying.current && (flying.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`);
  const grip = (id: string) => ({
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
