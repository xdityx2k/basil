// The record player's engine: a platter that is heavy, a needle, and a hand that can hold the record. What you hear is always the
// record at the speed it really turns, so it starts, stops and scratches the way a record does.
import { create } from 'zustand';
import { ALBUMS, albumOf, lengthOf, type Song } from './library.ts';

export type RoomId = 'rain' | 'waves' | 'hush';
/** The file of a beat goes on a little past its end, so the loop can stay clear of both. */
const LEAD = 0.6;
/** How long the arm takes to the record, or back, and to another place in the same song. */
export const SWING = 620;
const NEAR = 280;
/** One turn at 33, in milliseconds. */
export const TURN = 1800;
export const RPM = { 33: 1, 45: 1.35 } as const;

interface Deck {
  album: string;
  /** Which of its songs the needle is in. */
  song: number;
  spinning: boolean;
  /** The needle is on the record. */
  down: boolean;
  /** The last time it was put there, and how long the arm took. */
  dropped: { ms: number };
  rpm: 33 | 45;
  /** How much faster or slower, from -1 to 1. */
  pitch: number;
  /** How loud each sound of the room is, from 0 to 1. */
  room: Record<RoomId, number>;
  /** A record is on its way from the net. */
  loading: boolean;
}
export const useDeck = create<Deck>()(() => ({
  album: ALBUMS[0]!.id,
  song: 0,
  spinning: false,
  down: false,
  dropped: { ms: SWING },
  rpm: 33,
  pitch: 0,
  room: { rain: 0, waves: 0, hush: 0 },
  loading: false,
}));
const deck = useDeck.getState;
const change = useDeck.setState;

/* What makes the sound */
/** Always the same: how loud it is, is up to the device. */
const LOUD = 0.9;
let ctx: AudioContext | undefined;
let out: GainNode;
let needle: GainNode;
function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    // Nothing gets louder than the speakers can take.
    const limit = new DynamicsCompressorNode(ctx, { threshold: -6, knee: 6, ratio: 12, attack: 0.004, release: 0.2 });
    out = new GainNode(ctx, { gain: LOUD });
    needle = new GainNode(ctx, { gain: 0 });
    needle.connect(out).connect(limit).connect(ctx.destination);
  }
  clearTimeout(resting);
  void ctx.resume();
  return ctx;
}
let resting: number | undefined;
/** With nothing to hear, the sound card can sleep. */
function rest() {
  clearTimeout(resting);
  resting = window.setTimeout(() => {
    if (!deck().spinning && !Object.values(deck().room).some(Boolean)) void ctx?.suspend();
  }, 2500);
}

/** Songs as they came from the net. Only the one you hear is unpacked, because that takes a lot of memory. */
const parcels = new Map<string, Promise<ArrayBuffer>>();
function fetchSong({ id }: Song) {
  const old = parcels.get(id);
  if (old) return old;
  const parcel = fetch(new URL(`music/${id}.mp3`, document.baseURI)).then((r) =>
    r.ok ? r.arrayBuffer() : Promise.reject(new Error('No such song')),
  );
  parcels.set(id, parcel);
  parcel.catch(() => parcels.delete(id));
  return parcel;
}
let pressing: { id: string; sound: AudioBuffer } | undefined;
async function unpack(song: Song) {
  if (pressing?.id === song.id) return pressing;
  const parcel = await fetchSong(song);
  // Unpacking empties the parcel. The browser still has the file.
  parcels.delete(song.id);
  return { id: song.id, sound: await wake().decodeAudioData(parcel) };
}
/** The last seconds before a place, turned around, for a hand that pulls the record back. */
const PULL = 10;
function backwards(from: AudioBuffer, until: number) {
  const { sampleRate, numberOfChannels } = from;
  const end = Math.min(from.length, Math.round(until * sampleRate));
  const start = Math.max(0, end - PULL * sampleRate);
  const back = new AudioBuffer({ length: Math.max(1, end - start), numberOfChannels, sampleRate });
  for (let c = 0; c < numberOfChannels; c++) back.copyToChannel(from.getChannelData(c).slice(start, end).reverse(), c);
  return back;
}

let playing: { source: AudioBufferSourceNode; gain: GainNode; back: boolean } | undefined;
/** Where the needle is, in seconds of this song, when that was, and how fast it went since. */
let place = 0;
let placed = 0;
let rate = 0;
const now = () => albumOf(deck().album).songs[deck().song]!;
function follow() {
  const at = performance.now();
  if (playing) place = Math.max(0, place + ((at - placed) / 1000) * rate);
  placed = at;
}
/** How far through this song the needle is, from 0 to 1. */
export const progress = () => (follow(), Math.min(1, place / lengthOf(now())));
/** Where it is on the record: 1.5 is halfway through the second song. */
export const groove = () => deck().song + progress();

const SOFT = 0.012;
/** A record that hardly moves can hardly be heard. */
const loud = () => Math.min(1, Math.abs(rate) * 4);
function hush() {
  if (!playing || !ctx) return;
  const { source, gain } = playing;
  playing = undefined;
  gain.gain.setTargetAtTime(0, ctx.currentTime, SOFT / 2);
  source.stop(ctx.currentTime + SOFT * 5);
}
/** Plays from where the needle is, in the direction the record turns. */
function sound(back: boolean) {
  if (!pressing || !ctx) return;
  hush();
  const { seconds, rounds } = now();
  // A beat goes round and round. A song has an end.
  const loop = !!rounds && !back;
  const at = rounds ? LEAD + (place % seconds) : place;
  const buffer = back ? backwards(pressing.sound, at) : pressing.sound;
  const source = new AudioBufferSourceNode(ctx, { buffer, loop, loopStart: LEAD, loopEnd: LEAD + seconds });
  source.playbackRate.value = Math.max(0.001, Math.abs(rate));
  const gain = new GainNode(ctx, { gain: 0 });
  gain.gain.setTargetAtTime(loud(), ctx.currentTime, SOFT / 2);
  source.connect(gain).connect(needle);
  source.start(0, back ? 0 : at);
  playing = { source, gain, back };
}

/* The platter. Every picture of it turns along. */
const pictures = new Set<Animation>();
export function turnWith(picture: Animation) {
  pictures.add(picture);
  picture.playbackRate = rate;
  if (!rate) picture.pause();
  return () => void pictures.delete(picture);
}
function turnAt(next: number) {
  follow();
  rate = next;
  for (const p of pictures) {
    p.playbackRate = rate;
    if (rate) p.play();
    else p.pause();
  }
  if (!playing || !ctx) return;
  if (rate && rate < 0 !== playing.back) return sound(rate < 0);
  playing.source.playbackRate.setTargetAtTime(Math.max(0.001, Math.abs(rate)), ctx.currentTime, 0.012);
  playing.gain.gain.setTargetAtTime(loud(), ctx.currentTime, 0.015);
}
const PITCH = 0.12;
const wanted = () => (deck().spinning ? RPM[deck().rpm] * (1 + deck().pitch * PITCH) : 0);
let ramp = 0;
/** A platter is heavy: it takes a moment to get up to speed, and longer to stop. */
function settle(time = deck().spinning ? 650 : 1200) {
  cancelAnimationFrame(ramp);
  const from = rate;
  const to = wanted();
  const start = performance.now();
  const step = (now: number) => {
    // A frame can begin a moment before now, and a record doesn't start backwards.
    const part = Math.min(1, Math.max(0, now - start) / time);
    turnAt(from + (to - from) * (1 - (1 - part) ** 2));
    if (part < 1) ramp = requestAnimationFrame(step);
    else if (!to) rest();
  };
  ramp = requestAnimationFrame(step);
}

/* The needle */
let landing: number | undefined;
let ending: number | undefined;
function lift() {
  clearTimeout(landing);
  clearTimeout(ending);
  follow();
  change({ down: false });
  hush();
}
/** The needle lands on this groove of the record, as `groove` counts them. Then the record turns, unless it should stay as it is. */
export async function drop(at = 0, ms = SWING, turns = true) {
  const { album, spinning } = deck();
  const { songs } = albumOf(album);
  const n = Math.min(songs.length - 1, Math.floor(at));
  const song = songs[n]!;
  lift();
  place = (at - n) * lengthOf(song);
  change({ song: n, down: true, dropped: { ms }, spinning: turns, loading: pressing?.id !== song.id });
  if (turns && !spinning) settle();
  const begun = performance.now();
  const isStill = () => deck().down && deck().album === album && now() === song;
  try {
    const next = await unpack(song);
    if (!isStill()) return;
    pressing = next;
  } catch {
    if (isStill()) change({ loading: false, down: false });
    return;
  }
  change({ loading: false });
  clearTimeout(landing);
  landing = window.setTimeout(
    () => {
      if (!isStill()) return;
      place = (at - n) * lengthOf(song);
      placed = performance.now();
      needle.gain.value = 1;
      sound(false);
      listen();
      if (!deck().spinning) rest();
    },
    Math.max(0, ms - (performance.now() - begun)),
  );
}
/** Goes to another place in this song, in seconds. A song that waits goes on waiting there. */
export function seek(seconds: number) {
  const { song, spinning, down } = deck();
  void drop(song + Math.min(0.999, seconds / lengthOf(now())), NEAR, spinning || !down);
}
/** After the last note comes the next song, and after the last song the next record. */
function listen() {
  const left = (1 - progress()) * lengthOf(now());
  if (left <= 0) return step(1);
  if (left < 30) {
    const after = beside(1);
    void fetchSong(albumOf(after.album).songs[after.song]!).catch(() => {});
  }
  ending = window.setTimeout(listen, Math.min(2000, Math.max(60, left * 1000)));
}

/* What the buttons do */
/** The song after this one, or before it. */
function beside(n: number) {
  const { album, song } = deck();
  if (albumOf(album).songs[song + n]) return { album, song: song + n };
  const next = ALBUMS[(ALBUMS.indexOf(albumOf(album)) + n + ALBUMS.length) % ALBUMS.length]!;
  return { album: next.id, song: n < 0 ? next.songs.length - 1 : 0 };
}
/** Puts a record on, and the needle on it. The arm goes back first when another one is playing. */
export function play(album = deck().album, song = 0) {
  wake();
  const { down, album: before } = deck();
  if (!down || before === album) {
    change({ album });
    return void drop(song);
  }
  lift();
  void fetchSong(albumOf(album).songs[song]!).catch(() => {});
  landing = window.setTimeout(() => {
    change({ album });
    void drop(song);
  }, SWING * 0.8);
}
export function step(n: number) {
  // Back first goes to the beginning of the song.
  if (n < 0 && place > 4) return play(deck().album, deck().song);
  const { album, song } = beside(n);
  play(album, song);
}
/** Stops the platter where it is, or lets it go on. */
export function toggle() {
  wake();
  const { spinning, down } = deck();
  if (!spinning && !down) return play(deck().album, deck().song);
  change({ spinning: !spinning });
  settle();
}
/** The arm goes back to its rest, and everything stops. */
export function putAway() {
  lift();
  change({ spinning: false });
  settle();
}
/** The arm is in your hand. */
export const pickUpNeedle = lift;
export function setSpeed(part: Partial<Pick<Deck, 'rpm' | 'pitch'>>) {
  change(part);
  if (deck().spinning) settle(260);
}

/* A hand on the record */
let holds: number | undefined;
/** Moves the record by hand: how far, in turns, and in how many milliseconds. */
export function scratch(turns: number, ms: number) {
  cancelAnimationFrame(ramp);
  clearTimeout(holds);
  const hand = ms ? Math.max(-6, Math.min(6, (turns * TURN) / ms)) : 0;
  turnAt(hand * 0.7 + rate * 0.3);
  // The hand can stop and still hold it.
  holds = window.setTimeout(() => turnAt(0), 50);
}
export function letGo() {
  clearTimeout(holds);
  settle(420);
}

/* The room: soft sounds under the music, made here and never the same twice. */
const NOISE = 9;
const SEAM = 1.5;
/** Noise that repeats without a seam: its end is mixed into its beginning. */
function noise(ctx: AudioContext, brown: boolean) {
  const { sampleRate } = ctx;
  const [length, seam] = [sampleRate * NOISE, Math.round(sampleRate * SEAM)];
  const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate });
  for (let c = 0; c < 2; c++) {
    const long = new Float32Array(length + seam);
    let last = 0;
    for (let i = 0; i < long.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      long[i] = brown ? last * 3.2 : white * 0.4;
    }
    for (let i = 0; i < seam; i++) {
      const part = i / seam;
      long[i] = long[i]! * Math.sqrt(part) + long[length + i]! * Math.sqrt(1 - part);
    }
    buffer.copyToChannel(long.subarray(0, length), c);
  }
  return new AudioBufferSourceNode(ctx, { buffer, loop: true });
}
const filtered = (type: BiquadFilterType, frequency: number, Q = 0.5) => new BiquadFilterNode(ctx!, { type, frequency, Q });
const MAKE: Record<RoomId, (ctx: AudioContext, to: AudioNode) => AudioScheduledSourceNode[]> = {
  rain(ctx, to) {
    const [low, high] = [noise(ctx, true), noise(ctx, false)];
    low.connect(filtered('lowpass', 800)).connect(to);
    high
      .connect(filtered('bandpass', 3600))
      .connect(filtered('lowpass', 6000))
      .connect(new GainNode(ctx, { gain: 0.12 }))
      .connect(to);
    return [low, high];
  },
  waves(ctx, to) {
    const water = noise(ctx, true);
    const swell = new GainNode(ctx, { gain: 0.6 });
    const pace = new OscillatorNode(ctx, { frequency: 0.085 });
    pace.connect(new GainNode(ctx, { gain: 0.4 })).connect(swell.gain);
    water.connect(filtered('lowpass', 600)).connect(swell).connect(to);
    return [water, pace];
  },
  hush(ctx, to) {
    const deep = noise(ctx, true);
    deep.connect(filtered('lowpass', 260)).connect(to);
    return [deep];
  },
};
const rooms = new Map<RoomId, GainNode>();
export function setRoom(id: RoomId, loud: number) {
  change({ room: { ...deck().room, [id]: loud } });
  const c = wake();
  let gain = rooms.get(id);
  if (!gain && loud) {
    gain = new GainNode(c, { gain: 0 });
    gain.connect(out);
    MAKE[id](c, gain).forEach((s) => s.start());
    rooms.set(id, gain);
  }
  gain?.gain.setTargetAtTime(loud * 0.7, c.currentTime, 0.12);
  if (!loud) rest();
}
