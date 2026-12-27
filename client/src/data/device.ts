// The device's own keys for music: play and pause on a laptop, on headphones or on a lock screen, and the space bar in Basil.
// Browsers give the first kind only to a page that plays a file, and a record player is no file. So a silent one plays along.
import { albumOf, lengthOf } from './library.ts';
import { drop, groove, progress, putAway, step, toggle, useDeck } from './music.ts';

const SILENCE = { seconds: 12, rate: 8000 };
/** Shorter files don't count as music. */
function silence() {
  const { seconds, rate } = SILENCE;
  const length = seconds * rate;
  const file = new DataView(new ArrayBuffer(44 + length));
  const write = (at: number, text: string) => [...text].forEach((c, i) => file.setUint8(at + i, c.charCodeAt(0)));
  write(0, 'RIFF');
  file.setUint32(4, 36 + length, true);
  write(8, 'WAVEfmt ');
  file.setUint32(16, 16, true);
  // Plain samples, one channel, one byte each.
  file.setUint16(20, 1, true);
  file.setUint16(22, 1, true);
  file.setUint32(24, rate, true);
  file.setUint32(28, rate, true);
  file.setUint16(32, 1, true);
  file.setUint16(34, 8, true);
  write(36, 'data');
  file.setUint32(40, length, true);
  new Uint8Array(file.buffer, 44).fill(128);
  return URL.createObjectURL(new Blob([file], { type: 'audio/wav' }));
}

const deck = useDeck.getState;
const session = navigator.mediaSession as MediaSession | undefined;
let along: HTMLAudioElement | undefined;

function follow(on: boolean) {
  if (!along) {
    along = Object.assign(new Audio(silence()), { loop: true });
    // The device can also stop it by itself, when a call comes in or the headphones come out.
    along.addEventListener('pause', () => deck().spinning && toggle());
  }
  if (on) void along.play().catch(() => {});
  else along.pause();
  if (session) session.playbackState = on ? 'playing' : 'paused';
}
function tell() {
  if (!session) return;
  const album = albumOf(deck().album);
  const song = album.songs[deck().song]!;
  const cover = (size: string) => new URL(`covers/${album.id}${size}.webp`, document.baseURI).href;
  session.metadata = new MediaMetadata({
    title: song.name,
    artist: song.by ?? album.by,
    album: album.name,
    artwork: [{ src: cover(''), type: 'image/webp' }],
  });
  const duration = lengthOf(song);
  session.setPositionState?.({ duration, position: Math.min(duration, progress() * duration) });
}
const does: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
  play: () => deck().spinning || toggle(),
  pause: () => deck().spinning && toggle(),
  stop: putAway,
  nexttrack: () => step(1),
  previoustrack: () => step(-1),
  seekto: ({ seekTime = 0 }) => void drop(Math.floor(groove()) + seekTime / lengthOf(albumOf(deck().album).songs[deck().song]!)),
};

/** What the space bar already does something for: writing, a button you came to with the keyboard, and the hand on a board. */
const TAKEN = 'input, textarea, select, [contenteditable], canvas, :is(button, a):focus-visible';
const isFree = (at: Element) => !at.closest(TAKEN) && !document.querySelector('.screen.on .surface');
function onSpace(e: KeyboardEvent) {
  if (e.key !== ' ' || e.repeat || e.defaultPrevented || !isFree(e.target as Element)) return;
  // Before any music, it scrolls the page as it always did.
  if (!deck().down && !document.querySelector('.player-full')) return;
  e.preventDefault();
  toggle();
}

for (const [action, act] of Object.entries(does)) {
  try {
    session?.setActionHandler(action as MediaSessionAction, act);
  } catch {
    // A browser that doesn't know this key.
  }
}
addEventListener('keydown', onSpace);
useDeck.subscribe((now, before) => {
  if (now.spinning !== before.spinning) follow(now.spinning);
  if (now.album !== before.album || now.song !== before.song || now.down !== before.down) tell();
});
