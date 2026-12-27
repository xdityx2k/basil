// The player: Spotify when it is connected, and sounds to focus with either way.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { create } from 'zustand';
import { friendly, useBasil, type Spotify, type Track } from '../../../data/store.ts';
import { cx, IconButton } from '../../../parts/basics.tsx';
import { Symbol } from '../../../parts/icons.tsx';
import type { BodyProps } from '../kinds.tsx';
import { playSound, SOUNDS, type SoundId } from '../sounds.ts';

/** Kept outside the widget, so music goes on while you work in an app. */
const useSound = create<{ id: SoundId; on: boolean }>()(() => ({ id: 'rain', on: false }));
const play = (id: SoundId, on = true) => {
  useSound.setState({ id, on });
  playSound(on ? id : null);
};

export function MusicWidget({ on, size }: BodyProps) {
  const spotify = useBasil((s) => s.backend.spotify);
  const [fromSpotify, setFromSpotify] = useState(false);
  const other = (
    <button type="button" className="source" onClick={() => setFromSpotify(!fromSpotify)}>
      {fromSpotify ? 'Focus sounds' : 'Spotify'}
    </button>
  );
  if (!fromSpotify) return <Focus size={size} other={other} />;
  return spotify ? <SpotifyPlayer spotify={spotify} on={on} size={size} other={other} /> : <NoSpotify other={other} />;
}

interface FaceProps {
  size: BodyProps['size'];
  /** What the colours come from: a sound, or the cover of an album. */
  look: string;
  cover?: string;
  name: string;
  by: string;
  playing: boolean;
  /** Switches to the other place music comes from. */
  other: ReactNode;
  controls: ReactNode;
  children?: ReactNode;
}
const Face = ({ size, look, cover, name, by, playing, other, controls, children }: FaceProps) => (
  <div className={cx('player', size, look)}>
    {cover && <img className="wash" src={cover} alt="" />}
    <span className="cover">
      {cover ? (
        <img src={cover} alt="" />
      ) : (
        <span className={cx('bars', playing && 'on')} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </span>
    <div className="playing">
      {other}
      <b className="one">{name}</b>
      <span className="one">{by}</span>
      <div className="controls">{controls}</div>
    </div>
    {size === 'l' && children}
  </div>
);
interface ControlsProps {
  on: boolean;
  onPlay: () => void;
  onBack: () => void;
  onNext: () => void;
}
const Controls = ({ on, onPlay, onBack, onNext }: ControlsProps) => (
  <>
    <IconButton icon="skip" className="spin" size={20} label="Previous" onClick={onBack} />
    <button type="button" className="play" aria-label={on ? 'Pause' : 'Play'} onClick={onPlay}>
      <Symbol name={on ? 'pause' : 'play'} size={19} weight={on ? 3.4 : 1.5} />
    </button>
    <IconButton icon="skip" size={20} label="Next" onClick={onNext} />
  </>
);

function Focus({ size, other }: { size: BodyProps['size']; other: ReactNode }) {
  const { id, on } = useSound();
  const i = SOUNDS.findIndex((s) => s.id === id);
  const sound = SOUNDS[i]!;
  const step = (n: number) => play(SOUNDS[(i + n + SOUNDS.length) % SOUNDS.length]!.id);
  return (
    <Face
      size={size}
      look={id}
      name={sound.name}
      by={sound.about}
      playing={on}
      other={other}
      controls={<Controls on={on} onPlay={() => play(id, !on)} onBack={() => step(-1)} onNext={() => step(1)} />}
    >
      <ul className="choices">
        {SOUNDS.map((s) => (
          <li key={s.id}>
            <button type="button" aria-pressed={s.id === id} onClick={() => play(s.id)}>
              {s.name}
            </button>
          </li>
        ))}
      </ul>
    </Face>
  );
}

const NoSpotify = ({ other }: { other: ReactNode }) => (
  <div className="player spotify ask">
    {other}
    <b>Spotify isn’t set up here yet</b>
    <span>Your engineers can switch it on with a Spotify app id.</span>
  </div>
);

const EVERY = 15_000;
function SpotifyPlayer({ spotify, on, size, other }: { spotify: Spotify; on: boolean; size: BodyProps['size']; other: ReactNode }) {
  /** undefined: not asked yet. null: nothing is playing. */
  const [track, setTrack] = useState<Track | null>();
  const [found, setFound] = useState<Track[]>();
  const [says, setSays] = useState('');
  const [again, setAgain] = useState(0);
  const { signIn, steer } = spotify;

  useEffect(() => {
    if (!on || signIn) return;
    let gone = false;
    const read = () =>
      spotify.now().then(
        (t) => !gone && (setTrack(t), setSays('')),
        (e) => !gone && (setTrack(null), setSays(friendly(e, 'Spotify didn’t answer.'))),
      );
    void read();
    // Where Basil can steer, it also keeps up. Elsewhere it asks once, and again when you do.
    const timer = steer && setInterval(read, EVERY);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [spotify, on, signIn, steer, again]);

  if (signIn)
    return (
      <div className="player spotify ask">
        {other}
        <b>Play your own music here</b>
        <a className="btn" href={signIn}>
          Connect Spotify
        </a>
      </div>
    );

  const run = (work: Promise<unknown>) =>
    work.then(
      // Spotify needs a moment before it tells of the change.
      () => setTimeout(() => setAgain((n) => n + 1), 500),
      (e) => setSays(friendly(e, 'Spotify didn’t do that.')),
    );
  const start = (t: Track) => {
    if (!steer) return;
    setTrack({ ...t, playing: true });
    void run(steer('play', t.uri));
  };
  const search = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const words = String(new FormData(e.currentTarget).get('words')).trim();
    if (!words) return setFound(undefined);
    setSays('Searching');
    spotify.search(words).then(
      (list) => (setFound(list), setSays(list.length ? '' : 'Nothing found.')),
      (e) => setSays(friendly(e, 'Spotify didn’t answer.')),
    );
  };
  return (
    <Face
      size={size}
      look="spotify"
      cover={track?.cover}
      name={track?.name ?? (track === null ? 'Nothing playing' : 'Asking Spotify')}
      by={track?.by || says || (track === null ? 'Start something in Spotify' : '')}
      playing={!!track?.playing}
      other={other}
      controls={
        steer ? (
          <Controls
            on={!!track?.playing}
            onPlay={() => run(steer(track?.playing ? 'pause' : 'play'))}
            onBack={() => run(steer('previous'))}
            onNext={() => run(steer('next'))}
          />
        ) : (
          <>
            <IconButton icon="refresh" label="Ask Spotify again" onClick={() => setAgain((n) => n + 1)} />
            <a
              className="ib"
              href={track?.url ?? 'https://open.spotify.com'}
              target="_blank"
              rel="noreferrer"
              aria-label="Open Spotify"
              title="Open Spotify"
            >
              <Symbol name="out" />
            </a>
          </>
        )
      }
    >
      <form className="find" onSubmit={search}>
        <Symbol name="search" size={16} />
        <input name="words" placeholder="Find a song or a mood" aria-label="Search Spotify" enterKeyHint="search" autoComplete="off" />
      </form>
      {says && <small role="status">{says}</small>}
      <ul className="found">
        {found?.map((t) => (
          <li key={t.uri}>
            <TrackLink track={t} onPlay={steer && (() => start(t))} />
          </li>
        ))}
      </ul>
    </Face>
  );
}
function TrackLink({ track: t, onPlay }: { track: Track; onPlay?: () => void }) {
  const inside = (
    <>
      <span className="one grow">{t.name}</span>
      <span className="one">{t.by}</span>
      <Symbol name={onPlay ? 'play' : 'out'} size={14} />
    </>
  );
  if (onPlay)
    return (
      <button type="button" onClick={onPlay}>
        {inside}
      </button>
    );
  return (
    <a href={t.url} target="_blank" rel="noreferrer">
      {inside}
    </a>
  );
}
