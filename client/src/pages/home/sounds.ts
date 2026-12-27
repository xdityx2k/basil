// What the records play. It is made here as it plays: nothing to download, and nobody to pay.
export type SoundId = 'sunday' | 'keys' | 'rain' | 'waves' | 'hush';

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

/** Writes one bar after another, always a little before it is heard. */
function keepAhead(ctx: AudioContext, bar: number, write: (start: number) => void) {
  let next = ctx.currentTime + 0.1;
  const more = () => {
    for (; next < ctx.currentTime + 2; next += bar) write(next);
  };
  more();
  const timer = setInterval(more, 700);
  return () => clearInterval(timer);
}
/** The dust in the groove. */
function crackle(ctx: AudioContext, out: AudioNode) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() < 0.00022 ? (Math.random() - 0.5) * 0.9 : (Math.random() - 0.5) * 0.006;
  // The needle landing.
  for (let i = 0; i < 900; i++) data[i]! += Math.sin(i / 26) * Math.exp(-i / 240) * 0.35;
  const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: 0.2, loopEnd: 7 });
  source.connect(filtered(ctx, 'highpass', 300)).connect(out);
  source.start();
  return () => source.stop();
}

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
  sunday(ctx, out) {
    const [warm, hiss] = [filtered(ctx, 'lowpass', 1150), noise(ctx, false)];
    warm.connect(out);
    // One burst of noise per drum, cut from the same tape.
    const drums = new GainNode(ctx, { gain: 0 });
    hiss
      .connect(filtered(ctx, 'bandpass', 3400, 0.7))
      .connect(drums)
      .connect(out);
    hiss.start();
    const tone = (note: number, at: number, loud: number, length: number, type: OscillatorType = 'triangle') => {
      const gain = new GainNode(ctx, { gain: 0 });
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      const osc = new OscillatorNode(ctx, { type, frequency: 440 * 2 ** ((note - 69) / 12), detune: Math.random() * 8 - 4 });
      osc.connect(gain).connect(warm);
      osc.start(at);
      osc.stop(at + length);
    };
    const hit = (at: number, loud: number, length: number) => {
      drums.gain.setValueAtTime(loud, at);
      drums.gain.exponentialRampToValueAtTime(0.0001, at + length);
    };
    const kick = (at: number) => {
      const gain = new GainNode(ctx, { gain: 0.5 });
      gain.gain.setValueAtTime(0.5, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
      const osc = new OscillatorNode(ctx, { frequency: 120 });
      osc.frequency.setValueAtTime(120, at);
      osc.frequency.exponentialRampToValueAtTime(42, at + 0.12);
      osc.connect(gain).connect(out);
      osc.start(at);
      osc.stop(at + 0.3);
    };
    // Dm9, G13, Cmaj9, A7: a slow turn that never quite ends.
    const chords = [
      [38, 53, 57, 60, 64],
      [43, 53, 57, 59, 64],
      [36, 52, 55, 59, 62],
      [33, 49, 55, 59, 64],
    ];
    const melody = [76, 74, 72, 69, 67, 64];
    const BEAT = 60 / 74;
    let bar = 0;
    const stop = keepAhead(ctx, 4 * BEAT, (start) => {
      const [bass, ...upper] = chords[bar++ % chords.length]!;
      tone(bass!, start, 0.34, 1.5, 'sine');
      tone(bass!, start + 2.5 * BEAT, 0.24, 1, 'sine');
      for (const push of [0, 2.5]) upper.forEach((n, i) => tone(n, start + push * BEAT + i * 0.018, push ? 0.05 : 0.085, 2.4));
      for (let i = 0; i < 3; i++)
        if (Math.random() < 0.45) tone(melody[Math.floor(Math.random() * 6)]!, start + (1 + i + 0.5) * BEAT, 0.05, 1.1, 'sine');
      for (const b of [0, 2.5]) kick(start + b * BEAT);
      // Swung hats, and a soft snare on two and four.
      for (let i = 0; i < 8; i++) if (i % 4 !== 2) hit(start + (i / 2 + (i % 2 ? 0.08 : 0)) * BEAT, i % 2 ? 0.05 : 0.09, 0.05);
      for (const b of [1, 3]) hit(start + b * BEAT, 0.34, 0.16);
    });
    return () => {
      stop();
      hiss.stop();
    };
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
    const BEAT = 0.82;
    return keepAhead(ctx, 4 * BEAT, (start) => {
      const chord = chords[bar++ % chords.length]!;
      play(chord[0]! - 12, start, 0.2);
      for (let i = 0; i < 4; i++)
        if (i === 0 || Math.random() < 0.72)
          play(chord[1 + Math.floor(Math.random() * 4)]! + (Math.random() < 0.25 ? 12 : 0), start + i * BEAT, 0.09);
    });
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
  const [out, music] = [new GainNode(ctx, { gain: 0.5 }), new GainNode(ctx, { gain: 0 })];
  music.gain.setTargetAtTime(1, ctx.currentTime + 0.25, FADE / 3);
  music.connect(out).connect(ctx.destination);
  const parts = [MAKE[id](ctx, music), crackle(ctx, out)];
  playing = { out, stop: () => parts.forEach((stop) => stop()) };
}
