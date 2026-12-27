// The record player. It plays the records on the shelf, or shows what is on in Spotify.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { create } from 'zustand';
import { friendly, useBasil, type Spotify, type Track } from '../../data/store.ts';
import { cx, IconButton } from '../../parts/basics.tsx';
import { Symbol } from '../../parts/icons.tsx';
import { DISCS, SPOTIFY_COVER } from './records.tsx';
import { playSound, type SoundId } from './sounds.ts';

/** How long the arm takes to reach the record, or to leave it. */
const SWING = 620;
const TURN = 1800;

/** Kept outside the player, so the music goes on while you work in another app. */
const useDisc = create<{ id: SoundId; on: boolean }>()(() => ({ id: 'sunday', on: false }));
let landing: number | undefined;
function play(id: SoundId, on = true) {
  const { on: was, id: before } = useDisc.getState();
  clearTimeout(landing);
  playSound(null);
  if (!on) return useDisc.setState({ on });
  const start = () => {
    useDisc.setState({ id, on });
    // The music starts when the needle lands.
    landing = window.setTimeout(() => playSound(id), SWING);
  };
  if (!was || before === id) return start();
  // The arm goes back before another record can be put on.
  useDisc.setState({ on: false });
  landing = window.setTimeout(start, SWING);
}

export function Player({ on }: { on: boolean }) {
  const [spotify, setSpotify] = useState(false);
  const { id, on: playing } = useDisc();
  const shelf = (
    <ul className="shelf">
      {DISCS.map((d) => (
        <li key={d.id}>
          <button
            type="button"
            className={cx(!spotify && d.id === id && 'on')}
            title={d.name}
            aria-label={`Play ${d.name}`}
            onClick={() => {
              setSpotify(false);
              play(d.id);
            }}
          >
            {d.cover}
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          className={cx(spotify && 'on')}
          title="Spotify"
          aria-label="Spotify"
          onClick={() => {
            if (playing) play(id, false);
            setSpotify(true);
          }}
        >
          {SPOTIFY_COVER}
        </button>
      </li>
    </ul>
  );
  if (spotify) return <SpotifyDeck on={on} shelf={shelf} />;
  const i = DISCS.findIndex((d) => d.id === id);
  const disc = DISCS[i]!;
  const step = (n: number) => play(DISCS[(i + n + DISCS.length) % DISCS.length]!.id);
  return (
    <section className="music" aria-label="Music">
      <Deck label={disc.cover} spinning={playing} onPress={() => play(id, !playing)} />
      <Playing name={disc.name} by={disc.about}>
        <Controls on={playing} onPlay={() => play(id, !playing)} onStep={step} />
      </Playing>
      {shelf}
    </section>
  );
}

/** The turntable: a picture of it, the label that turns on it, and the arm. */
function Deck({ label, spinning, onPress }: { label: ReactNode; spinning: boolean; onPress?: () => void }) {
  const disc = useRef<HTMLSpanElement>(null);
  const turning = useRef<Animation>(null);
  useEffect(() => {
    const turn = disc.current!.animate({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, { duration: TURN, iterations: Infinity });
    turn.playbackRate = 0;
    turning.current = turn;
    return () => turn.cancel();
  }, []);
  // A platter is heavy: it takes a moment to get up to speed, and longer to stop.
  useEffect(() => {
    const turn = turning.current!;
    const [from, to] = [turn.playbackRate, spinning ? 1 : 0];
    const time = spinning ? 700 : 1300;
    const start = performance.now();
    let frame = requestAnimationFrame(function ramp(now) {
      const part = Math.min(1, (now - start) / time);
      turn.playbackRate = from + (to - from) * (1 - (1 - part) ** 2);
      if (part < 1) frame = requestAnimationFrame(ramp);
      else if (!to) turn.pause();
    });
    if (to) turn.play();
    return () => cancelAnimationFrame(frame);
  }, [spinning]);
  return (
    <div className={cx('deck', spinning && 'on')}>
      <img src="player/base.webp" alt="" draggable={false} />
      <span className="disc" ref={disc}>
        <span className="label">{label}</span>
      </span>
      <img className="arm" src="player/arm.webp" alt="" draggable={false} />
      {onPress && (
        <button type="button" className="press" aria-label={spinning ? 'Stop the record' : 'Play the record'} onClick={onPress} />
      )}
    </div>
  );
}

const Playing = ({ name, by, children }: { name: string; by: string; children?: ReactNode }) => (
  <div className="playing">
    <span className="grow">
      <b className="one">{name}</b>
      <span className="mut one">{by}</span>
    </span>
    {children}
  </div>
);
const Controls = ({ on, onPlay, onStep }: { on: boolean; onPlay: () => void; onStep: (n: number) => void }) => (
  <>
    <IconButton icon="skip" className="flipped" size={19} label="Previous" onClick={() => onStep(-1)} />
    <button type="button" className="play" aria-label={on ? 'Pause' : 'Play'} onClick={onPlay}>
      <Symbol name={on ? 'pause' : 'play'} size={18} weight={on ? 3.4 : 1.5} />
    </button>
    <IconButton icon="skip" size={19} label="Next" onClick={() => onStep(1)} />
  </>
);

/* Spotify */
const EVERY = 15_000;
/** What is playing, read once when you come here. Where Basil can also steer Spotify, it keeps up. */
function useSpotify(spotify: Spotify | undefined, on: boolean) {
  /** undefined: not asked yet. null: nothing is playing. */
  const [track, setTrack] = useState<Track | null>();
  const [says, setSays] = useState('');
  const [again, setAgain] = useState(0);
  const { signIn, steer } = spotify ?? {};
  useEffect(() => {
    if (!on || !spotify || signIn) return;
    let gone = false;
    const read = () =>
      spotify.now().then(
        (t) => !gone && setTrack(t),
        (e) => !gone && (setTrack(null), setSays(friendly(e, 'Spotify didn’t answer.'))),
      );
    void read();
    const timer = steer && setInterval(read, EVERY);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [spotify, on, signIn, steer, again]);
  const run = (work: Promise<unknown>) =>
    work.then(
      // Spotify needs a moment before it tells of the change.
      () => setTimeout(() => setAgain((n) => n + 1), 500),
      (e) => setSays(friendly(e, 'Spotify didn’t do that.')),
    );
  return { track, setTrack, says, setSays, run };
}

function SpotifyDeck({ on, shelf }: { on: boolean; shelf: ReactNode }) {
  const spotify = useBasil((s) => s.backend.spotify);
  const { track, setTrack, says, setSays, run } = useSpotify(spotify, on);
  const [found, setFound] = useState<Track[]>();
  const steer = spotify?.steer;
  const pick = (t: Track) => {
    setTrack({ ...t, playing: !!steer });
    if (steer) void run(steer('play', t.uri));
  };
  const search = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const words = String(new FormData(e.currentTarget).get('words')).trim();
    if (!spotify || !words) return setFound(undefined);
    setSays('Searching');
    spotify.search(words).then(
      (list) => (setFound(list), setSays(list.length ? '' : 'Nothing found.')),
      (e) => setSays(friendly(e, 'Spotify didn’t answer.')),
    );
  };
  const playing = !!track?.playing;
  return (
    <section className="music" aria-label="Spotify">
      <Deck label={track?.cover ? <img src={track.cover} alt="" /> : SPOTIFY_COVER} spinning={playing} />
      <Playing name={track?.name ?? 'Spotify'} by={track?.by ?? (spotify ? 'Nothing is playing' : 'Not connected yet')}>
        {steer ? (
          <Controls
            on={playing}
            onPlay={() => void run(steer(playing ? 'pause' : 'play'))}
            onStep={(n) => void run(steer(n < 0 ? 'previous' : 'next'))}
          />
        ) : (
          track?.url && <Open url={track.url} />
        )}
      </Playing>
      {shelf}
      {spotify?.signIn ? (
        <a className="btn" href={spotify.signIn}>
          Connect Spotify
        </a>
      ) : (
        spotify && (
          <>
            <form className="find in" onSubmit={search}>
              <Symbol name="search" size={16} />
              <input
                name="words"
                placeholder="Find a song or a mood"
                aria-label="Search Spotify"
                enterKeyHint="search"
                autoComplete="off"
              />
            </form>
            {found && (
              <ul className="found">
                {found.map((t) => (
                  <li key={t.uri}>
                    <button type="button" className="line" onClick={() => pick(t)}>
                      <span className="grow one">{t.name}</span>
                      <span className="mut one">{t.by}</span>
                    </button>
                    {!steer && t.url && <Open url={t.url} />}
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}
      <p className="mut" role="status">
        {says ||
          (!steer &&
            spotify &&
            !spotify.signIn &&
            'Songs open in Spotify. Playing them right here needs the hosted Basil and Spotify Premium.')}
        {!spotify && 'Your engineers can switch it on with a Spotify app id.'}
      </p>
    </section>
  );
}
const Open = ({ url }: { url: string }) => (
  <a className="ib" href={url} target="_blank" rel="noreferrer" aria-label="Open in Spotify" title="Open in Spotify">
    <Symbol name="out" size={17} />
  </a>
);
