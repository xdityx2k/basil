// The player: Spotify when it is connected, and sounds to focus with either way.
import { useEffect, useState, type FormEvent } from 'react';
import { create } from 'zustand';
import { friendly, useBasil, type Spotify, type Track } from '../../../data/store.ts';
import { cx, IconButton, Segments } from '../../../parts/basics.tsx';
import { Symbol } from '../../../parts/icons.tsx';
import type { BodyProps } from '../kinds.tsx';
import { playSound, SOUNDS, type SoundId } from '../sounds.ts';

/** Kept outside the widget, so music goes on while you work in an app. */
const useSound = create<{ id: SoundId; on: boolean }>()(() => ({ id: 'rain', on: false }));
const play = (id: SoundId, on = true) => {
  useSound.setState({ id, on });
  playSound(on ? id : null);
};

const SOURCES = [
  { id: 'spotify', name: 'Spotify' },
  { id: 'focus', name: 'Focus' },
] as const;
type Source = (typeof SOURCES)[number]['id'];

export function MusicWidget({ on, size }: BodyProps) {
  const spotify = useBasil((s) => s.backend.spotify);
  const [source, setSource] = useState<Source>('focus');
  return (
    <div className={cx('player', size)}>
      <Segments label="Play from" value={source} options={SOURCES} onChange={setSource} />
      {source === 'focus' ? <Focus size={size} /> : spotify ? <SpotifyPlayer spotify={spotify} on={on} size={size} /> : <NoSpotify />}
    </div>
  );
}

const Bars = ({ on }: { on: boolean }) => (
  <span className={cx('bars', on && 'on')} aria-hidden="true">
    <i />
    <i />
    <i />
    <i />
  </span>
);
function Focus({ size }: { size: BodyProps['size'] }) {
  const { id, on } = useSound();
  const i = SOUNDS.findIndex((s) => s.id === id);
  const sound = SOUNDS[i]!;
  const step = (n: number) => play(SOUNDS[(i + n + SOUNDS.length) % SOUNDS.length]!.id);
  return (
    <>
      <div className="playing">
        <span className={`cover ${id}`}>
          <Bars on={on} />
        </span>
        <span className="grow">
          <b className="one">{sound.name}</b>
          <span className="mut one">{sound.about}</span>
        </span>
        {size === 'm' && <PlayButton on={on} onClick={() => play(id, !on)} />}
      </div>
      {size === 'l' && (
        <>
          <Controls on={on} onPlay={() => play(id, !on)} onBack={() => step(-1)} onNext={() => step(1)} />
          <ul className="choices">
            {SOUNDS.map((s) => (
              <li key={s.id}>
                <button type="button" className={cx(s.id === id && 'on')} aria-pressed={s.id === id && on} onClick={() => play(s.id)}>
                  <i className={`cover ${s.id}`} />
                  {s.name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
const PlayButton = ({ on, onClick }: { on: boolean; onClick: () => void }) => (
  <button type="button" className="play" aria-label={on ? 'Pause' : 'Play'} onClick={onClick}>
    <Symbol name={on ? 'pause' : 'play'} size={20} weight={on ? 3 : 1.5} />
  </button>
);
const Controls = ({ on, onPlay, onBack, onNext }: { on: boolean; onPlay: () => void; onBack: () => void; onNext: () => void }) => (
  <div className="controls">
    <IconButton icon="skip" className="spin" size={22} label="Previous" onClick={onBack} />
    <PlayButton on={on} onClick={onPlay} />
    <IconButton icon="skip" size={22} label="Next" onClick={onNext} />
  </div>
);

const NoSpotify = () => (
  <div className="w-ask">
    <p>Spotify isn’t set up here yet.</p>
    <span className="mut">Your engineers can switch it on with a Spotify app id. Focus sounds work without it.</span>
  </div>
);

const EVERY = 15_000;
function SpotifyPlayer({ spotify, on, size }: { spotify: Spotify; on: boolean; size: BodyProps['size'] }) {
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
      <div className="w-ask">
        <p>Play your own music here.</p>
        <a className="btn pri" href={signIn}>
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
    <>
      <div className="playing">
        <span className="cover spotify">{track?.cover ? <img src={track.cover} alt="" /> : <Bars on={!!track?.playing} />}</span>
        <span className="grow">
          <b className="one">{track?.name ?? (track === null ? 'Nothing playing' : 'Asking Spotify')}</b>
          <span className="mut one">{track?.by || (track === null ? 'Start something in Spotify' : '')}</span>
        </span>
        {steer && size === 'm' && track ? (
          <PlayButton on={!!track.playing} onClick={() => run(steer(track.playing ? 'pause' : 'play'))} />
        ) : (
          !steer && <IconButton icon="refresh" label="Ask Spotify again" onClick={() => setAgain((n) => n + 1)} />
        )}
      </div>
      {steer && size === 'l' && (
        <Controls
          on={!!track?.playing}
          onPlay={() => run(steer(track?.playing ? 'pause' : 'play'))}
          onBack={() => run(steer('previous'))}
          onNext={() => run(steer('next'))}
        />
      )}
      {size === 'l' && (
        <form className="find in" onSubmit={search}>
          <Symbol name="search" size={16} />
          <input name="words" placeholder="Find a song or a mood" aria-label="Search Spotify" enterKeyHint="search" autoComplete="off" />
        </form>
      )}
      {says && (
        <small className="mut" role="status">
          {says}
        </small>
      )}
      {size === 'l' && (
        <ul className="lines found">
          {found?.map((t) => (
            <li key={t.uri}>
              <TrackLink track={t} onPlay={steer && (() => start(t))} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
function TrackLink({ track: t, onPlay }: { track: Track; onPlay?: () => void }) {
  const inside = (
    <>
      <span className="one grow">{t.name}</span>
      <span className="mut one">{t.by}</span>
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
