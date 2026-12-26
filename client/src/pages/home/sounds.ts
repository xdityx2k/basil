// Sounds to focus with, made here as they play: nothing to download, and nobody to pay.
export const SOUNDS = [
  { id: 'rain', name: 'Rain', about: 'On a window' },
  { id: 'waves', name: 'Waves', about: 'A slow shore' },
  { id: 'keys', name: 'Soft keys', about: 'A few warm notes' },
  { id: 'hush', name: 'Hush', about: 'Deep and even' },
] as const;
export type SoundId = (typeof SOUNDS)[number]['id'];

const FADE = 0.9;
/** A few seconds of noise that repeats without a seam. Brown is deeper than white. */
function noise(ctx: AudioContext, brown: boolean) {
  const buffer = ctx.createBuffer(2, ctx.sampleRate * 6, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = brown ? last * 3.5 : white * 0.5;
    }
    // The end fades into the beginning.
    const seam = ctx.sampleRate * 0.5;
    for (let i = 0; i < seam; i++) {
      const at = data.length - seam + i;
      data[at] = data[at]! * (1 - i / seam) + data[0]! * (i / seam);
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}
const filtered = (ctx: AudioContext, type: BiquadFilterType, frequency: number, Q = 0.6) =>
  new BiquadFilterNode(ctx, { type, frequency, Q });

/** Each one connects itself to `out` and returns how to stop. */
const MAKE: Record<SoundId, (ctx: AudioContext, out: AudioNode) => () => void> = {
  rain(ctx, out) {
    const [soft, drops] = [noise(ctx, true), noise(ctx, false)];
    const quiet = new GainNode(ctx, { gain: 0.09 });
    soft.connect(filtered(ctx, 'lowpass', 900)).connect(out);
    drops
      .connect(filtered(ctx, 'bandpass', 5200, 0.5))
      .connect(quiet)
      .connect(out);
    [soft, drops].forEach((s) => s.start());
    return () => [soft, drops].forEach((s) => s.stop());
  },
  waves(ctx, out) {
    const water = noise(ctx, true);
    const swell = new GainNode(ctx, { gain: 0.55 });
    const pace = new OscillatorNode(ctx, { frequency: 0.09 });
    pace.connect(new GainNode(ctx, { gain: 0.42 })).connect(swell.gain);
    water
      .connect(filtered(ctx, 'lowpass', 620))
      .connect(swell)
      .connect(out);
    water.start();
    pace.start();
    return () => [water, pace].forEach((s) => s.stop());
  },
  hush(ctx, out) {
    const deep = noise(ctx, true);
    deep.connect(filtered(ctx, 'lowpass', 320)).connect(out);
    deep.start();
    return () => deep.stop();
  },
  keys(ctx, out) {
    const echo = new DelayNode(ctx, { delayTime: 0.46, maxDelayTime: 1 });
    echo.connect(new GainNode(ctx, { gain: 0.42 })).connect(echo);
    const warm = filtered(ctx, 'lowpass', 1500);
    warm.connect(out);
    warm.connect(echo);
    echo.connect(new GainNode(ctx, { gain: 0.5 })).connect(out);
    const chords = [
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64, 69],
      [48, 55, 60, 64, 67],
      [55, 59, 62, 67, 69],
    ];
    const play = (note: number, at: number, loud: number) => {
      const frequency = 440 * 2 ** ((note - 69) / 12);
      const gain = new GainNode(ctx, { gain: 0 });
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 3.6);
      gain.connect(warm);
      for (const [times, type] of [
        [1, 'triangle'],
        [2, 'sine'],
      ] as const) {
        const tone = new OscillatorNode(ctx, { type, frequency: frequency * times });
        tone.connect(gain);
        tone.start(at);
        tone.stop(at + 3.7);
      }
    };
    let bar = 0;
    let next = ctx.currentTime + 0.1;
    const BEAT = 0.82;
    const write = () => {
      while (next < ctx.currentTime + 2) {
        const chord = chords[bar++ % chords.length]!;
        play(chord[0]! - 12, next, 0.2);
        for (let i = 0; i < 4; i++)
          if (i === 0 || Math.random() < 0.72)
            play(chord[1 + Math.floor(Math.random() * 4)]! + (Math.random() < 0.25 ? 12 : 0), next + i * BEAT, 0.09);
        next += 4 * BEAT;
      }
    };
    write();
    const timer = setInterval(write, 700);
    return () => clearInterval(timer);
  },
};

let ctx: AudioContext | undefined;
let playing: { out: GainNode; stop: () => void } | undefined;
function hushNow() {
  if (!playing || !ctx) return;
  const { out, stop } = playing;
  playing = undefined;
  out.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4);
  setTimeout(() => {
    stop();
    out.disconnect();
    if (!playing) void ctx?.suspend();
  }, FADE * 1000);
}
/** Plays one sound, or none. The last one fades out under it. */
export function playSound(id: SoundId | null) {
  hushNow();
  if (!id) return;
  ctx ??= new AudioContext();
  void ctx.resume();
  const out = new GainNode(ctx, { gain: 0 });
  out.gain.setTargetAtTime(0.5, ctx.currentTime, FADE / 3);
  out.connect(ctx.destination);
  playing = { out, stop: MAKE[id](ctx, out) };
}
