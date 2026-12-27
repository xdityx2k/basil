// The record player's engine: a platter that is heavy, a needle, and a hand that can hold the record. What you hear is always the
// record at the speed it really turns, so it starts, stops and scratches the way a record does.
import { create } from 'zustand';

export type DiscId = 'sunday' | 'chai' | 'rooftop' | 'keys' | 'monsoon' | 'nightbus' | 'planes' | 'bluehour';
export type RoomId = 'rain' | 'waves' | 'hush';
/** How long each recording is, in seconds, before it begins again. They are made by tools/records.py. */
const LENGTHS: Record<DiscId, number> = {
  sunday: 51.8919,
  chai: 46.8293,
  rooftop: 43.6363,
  keys: 58.1818,
  monsoon: 54.8571,
  nightbus: 50.5263,
  planes: 41.7391,
  bluehour: 61.9355,
};
export const DISC_IDS = Object.keys(LENGTHS) as DiscId[];
/** The file goes on a little past its end, so the loop can stay clear of both. */
const LEAD = 0.6;
/** One side is this many rounds. Then the next record goes on. */
const ROUNDS = 4;
/** How long the arm takes to the record, or back. */
export const SWING = 620;
/** One turn at 33, in milliseconds. */
export const TURN = 1800;
export const RPM = { 33: 1, 45: 1.35 } as const;

interface Deck {
  disc: DiscId;
  spinning: boolean;
  /** The needle is on the record. */
  down: boolean;
  rpm: 33 | 45;
  /** How much faster or slower, from -1 to 1. */
  pitch: number;
  volume: number;
  /** How loud each sound of the room is, from 0 to 1. */
  room: Record<RoomId, number>;
  /** A record is on its way from the net. */
  loading: boolean;
}
export const useDeck = create<Deck>()(() => ({
  disc: 'sunday',
  spinning: false,
  down: false,
  rpm: 33,
  pitch: 0,
  volume: 0.8,
  room: { rain: 0, waves: 0, hush: 0 },
  loading: false,
}));
const deck = useDeck.getState;
const change = useDeck.setState;

/* What makes the sound */
let ctx: AudioContext | undefined;
let out: GainNode;
let needle: GainNode;
function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    // Nothing gets louder than the speakers can take.
    const limit = new DynamicsCompressorNode(ctx, { threshold: -6, knee: 6, ratio: 12, attack: 0.004, release: 0.2 });
    out = new GainNode(ctx, { gain: deck().volume });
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

interface Pressing {
  on: AudioBuffer;
  back?: AudioBuffer;
}
const pressings = new Map<DiscId, Promise<Pressing>>();
const press = (id: DiscId) => {
  const old = pressings.get(id);
  if (old) return old;
  const made = fetch(new URL(`music/${id}.mp3`, document.baseURI))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('No such record'))))
    .then(async (data) => ({ on: await wake().decodeAudioData(data) }));
  pressings.set(id, made);
  made.catch(() => pressings.delete(id));
  return made;
};
/** Turned around, for a hand that pulls the record back. */
function backwards({ on }: Pressing) {
  const back = new AudioBuffer({ length: on.length, numberOfChannels: on.numberOfChannels, sampleRate: on.sampleRate });
  for (let c = 0; c < on.numberOfChannels; c++) back.copyToChannel(on.getChannelData(c).slice().reverse(), c);
  return back;
}

let pressing: Pressing | undefined;
let playing: { source: AudioBufferSourceNode; gain: GainNode; back: boolean } | undefined;
/** Where the needle is, in seconds of this side, when that was, and how fast it went since. */
let place = 0;
let placed = 0;
let rate = 0;
const side = () => LENGTHS[deck().disc] * ROUNDS;
function follow() {
  const now = performance.now();
  if (deck().down) place = Math.max(0, place + ((now - placed) / 1000) * rate);
  placed = now;
}
/** How far through the side the needle is, from 0 to 1. */
export const progress = () => (follow(), Math.min(1, place / side()));

const SOFT = 0.012;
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
  const length = LENGTHS[deck().disc];
  const buffer = back ? (pressing.back ??= backwards(pressing)) : pressing.on;
  const start = back ? buffer.duration - LEAD - length : LEAD;
  const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: start, loopEnd: start + length });
  source.playbackRate.value = Math.max(0.001, Math.abs(rate));
  const gain = new GainNode(ctx, { gain: 0 });
  gain.gain.setTargetAtTime(1, ctx.currentTime, SOFT / 2);
  source.connect(gain).connect(needle);
  const at = place % length;
  source.start(0, start + (back ? length - at : at));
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
  // A record that hardly moves can hardly be heard.
  playing.gain.gain.setTargetAtTime(Math.min(1, Math.abs(rate) * 4), ctx.currentTime, 0.015);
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
    const part = Math.min(1, (now - start) / time);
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
/** The needle lands, `at` this part of the side. */
export async function drop(at = 0) {
  const { disc, spinning } = deck();
  lift();
  place = at * side();
  change({ down: true, spinning: true, loading: !pressings.has(disc) });
  if (!spinning) settle();
  let next: Pressing;
  try {
    next = await press(disc);
  } catch {
    return change({ loading: false, down: false });
  }
  change({ loading: false });
  clearTimeout(landing);
  landing = window.setTimeout(() => {
    if (!deck().down || deck().disc !== disc) return;
    pressing = next;
    place = at * side();
    placed = performance.now();
    needle.gain.value = 1;
    sound(false);
    const check = () => {
      if (progress() >= 1) return play(neighbour(1));
      ending = window.setTimeout(check, 2000);
    };
    check();
  }, SWING);
}

/* What the buttons do */
const neighbour = (n: number) => DISC_IDS[(DISC_IDS.indexOf(deck().disc) + n + DISC_IDS.length) % DISC_IDS.length]!;
/** Puts a record on, and the needle on it. The arm goes back first when another one is playing. */
export function play(disc: DiscId = deck().disc) {
  wake();
  const { down, disc: before } = deck();
  if (!down || before === disc) {
    change({ disc });
    return void drop();
  }
  lift();
  void press(disc).catch(() => {});
  landing = window.setTimeout(() => {
    change({ disc });
    void drop();
  }, SWING * 0.8);
}
export const step = (n: number) => play(neighbour(n));
/** Stops the platter where it is, or lets it go on. */
export function toggle() {
  wake();
  const { spinning, down } = deck();
  if (!spinning && !down) return play();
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
export function setVolume(volume: number) {
  change({ volume });
  if (ctx) out.gain.setTargetAtTime(volume, ctx.currentTime, 0.03);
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
