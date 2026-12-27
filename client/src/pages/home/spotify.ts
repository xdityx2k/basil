// What Spotify is playing, and finding something else in it.
import { useEffect, useState } from 'react';
import { friendly, type Spotify, type Track } from '../../data/store.ts';

const EVERY = 15_000;
/** What is playing, read once when you come here. Where Basil can also steer Spotify, it keeps up. */
export function useSpotify(spotify: Spotify | undefined, on: boolean) {
  /** undefined: not asked yet. null: nothing is playing. */
  const [track, setTrack] = useState<Track | null>();
  const [found, setFound] = useState<Track[]>();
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
  const run = (what: 'play' | 'pause' | 'next' | 'previous', uri?: string) =>
    steer?.(what, uri).then(
      // Spotify needs a moment before it tells of the change.
      () => setTimeout(() => setAgain((n) => n + 1), 500),
      (e) => setSays(friendly(e, 'Spotify didn’t do that.')),
    );
  const pick = (t: Track) => {
    setTrack({ ...t, playing: !!steer });
    void run('play', t.uri);
  };
  const search = (words: string) => {
    if (!spotify || !words) return setFound(undefined);
    setSays('Searching');
    spotify.search(words).then(
      (list) => (setFound(list), setSays(list.length ? '' : 'Nothing found.')),
      (e) => setSays(friendly(e, 'Spotify didn’t answer.')),
    );
  };
  return { track, found, says, run, pick, search };
}
