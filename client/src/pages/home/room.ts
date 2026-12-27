// Draws paper toss: an empty studio with a bin some way off, a fan, and the paper. Places are in metres, `z` away from you.
// The pictures come from tools/toss.py.
export interface Point {
  x: number;
  y: number;
  z: number;
}
export const BIN = { height: 0.72, top: 0.35, bottom: 0.26 };
export const PAPER = 0.13;
const EYE = { height: 1.42, back: 2.3 };
const FOCAL = 1.32;
const HORIZON = 0.3;

/** How wide each picture is, in metres, or in the size of the paper. */
const BIN_WIDE = 1.2;
const FAN = { wide: 0.8, high: 1.326, head: 0.318, up: 0.86, narrow: 0.62 };
const PAPER_WIDE = 2.3;
const FRAMES = 24;
/** You look down at the bin at an angle where its opening is this much less high than it is wide. */
const OPENING = 0.314;
const RIM = 0.015;

type Picture = HTMLImageElement | HTMLCanvasElement;
const NAMES = ['bin', 'fan-stand', 'fan-blades', 'fan-front', 'paper'] as const;
type Things = Record<(typeof NAMES)[number], Picture>;

const load = async (name: string) => {
  const image = new Image();
  image.src = `toss/${name}.webp`;
  await image.decode();
  return image;
};
/** The same thing by lamplight. */
function dimmed(image: HTMLImageElement) {
  const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight });
  const c = canvas.getContext('2d')!;
  c.drawImage(image, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(16, 18, 28, 0.28)';
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}
/** Fetched once, however often the game is opened. */
const looks = new Map<boolean, Promise<Things>>();
function lookOf(dark: boolean) {
  let look = looks.get(dark);
  if (!look) {
    look = Promise.all(NAMES.map(load)).then(
      (images) => Object.fromEntries(NAMES.map((name, i) => [name, dark ? dimmed(images[i]!) : images[i]!])) as Things,
    );
    looks.set(dark, look);
    look.catch(() => looks.delete(dark));
  }
  return look;
}

/** The studio has no corners: the wall becomes the floor a little below the horizon, and the light is on the middle. */
const STUDIO = {
  day: {
    back: ['#b9cfe0', '#cfdfea', '#dae6ee', '#c4d6e3'],
    light: '255, 255, 255',
    glow: 0.6,
    ink: 'rgba(52, 78, 102, 0.85)',
    air: '255, 255, 255',
  },
  night: {
    back: ['#0c0d10', '#14161b', '#1a1c22', '#0f1014'],
    light: '122, 134, 168',
    glow: 0.5,
    ink: 'rgba(226, 232, 255, 0.9)',
    air: '214, 224, 255',
  },
};
const TURNS = [0, 0.3, 0.46, 1];

/** One thread of the air that the fan blows. `along` is how far it has come, from 0 at the fan to 1 at the far side. */
export interface Wisp {
  along: number;
  /** How much it spreads out on its way: up, and towards you. */
  up: number;
  near: number;
  phase: number;
}
const WISP = { long: 1.7, wide: 0.024, steps: 18 };

export class Room {
  dark = false;
  width = 0;
  height = 0;
  private c: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  private back = document.createElement('canvas');
  private font = '';
  private things?: Things;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d')!;
  }
  resize() {
    const sharp = Math.min(2, devicePixelRatio);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    for (const canvas of [this.canvas, this.back]) {
      canvas.width = this.width * sharp;
      canvas.height = this.height * sharp;
      const c = canvas.getContext('2d')!;
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      c.imageSmoothingQuality = 'high';
    }
    this.font = getComputedStyle(this.canvas).fontFamily;
    if (this.width) this.paint();
  }
  /** Gets the pictures for this time of day. */
  async furnish() {
    const { dark } = this;
    const things = await lookOf(dark);
    if (dark === this.dark) this.things = things;
  }
  private get studio() {
    return this.dark ? STUDIO.night : STUDIO.day;
  }
  /** The room is painted once for each size, because it never changes. */
  private paint() {
    const { studio, width, height } = this;
    const c = this.back.getContext('2d')!;
    const down = c.createLinearGradient(0, 0, 0, height);
    studio.back.forEach((colour, i) => down.addColorStop(TURNS[i]!, colour));
    c.fillStyle = down;
    c.fillRect(0, 0, width, height);
    const middle = this.at({ x: 0, y: 0.4, z: 3 });
    const pool = c.createRadialGradient(middle.x, middle.y, 0, middle.x, middle.y, height * 0.95);
    pool.addColorStop(0, `rgba(${studio.light}, ${studio.glow})`);
    pool.addColorStop(1, `rgba(${studio.light}, 0)`);
    c.fillStyle = pool;
    c.fillRect(0, 0, width, height);
  }
  /** Where a place in the room is on the canvas, and how many pixels a metre is there. */
  at({ x, y, z }: Point) {
    const scale = (this.height * FOCAL) / (z + EYE.back);
    return { x: this.width / 2 + x * scale, y: this.height * HORIZON + (EYE.height - y) * scale, scale };
  }
  clear() {
    this.c.drawImage(this.back, 0, 0, this.width, this.height);
  }

  private put(image: Picture, x: number, y: number, wide: number, high = wide) {
    this.c.drawImage(image, x - wide / 2, y - high / 2, wide, high);
  }
  private binAt(z: number) {
    const [foot, rim] = [this.at({ x: 0, y: 0, z }), this.at({ x: 0, y: BIN.height, z })];
    const wide = BIN_WIDE * rim.scale;
    // The picture is as high as it is wide, seen from a little above.
    return { rim, foot, wide, high: (wide * OPENING) / 0.3, middle: (rim.y + foot.y) / 2 };
  }
  /** The bin twice: things inside it are drawn after the whole and before its near side. */
  binBack(z: number) {
    const { rim, wide, high, middle } = this.binAt(z);
    this.shadow(0.1, z, BIN.bottom * 2, 0.3);
    if (this.things) this.put(this.things.bin, rim.x, middle, wide, high);
  }
  binFront(z: number) {
    if (!this.things) return;
    const { c } = this;
    const { rim, wide, high, middle } = this.binAt(z);
    const inside = (BIN.top - RIM) * rim.scale;
    c.save();
    c.beginPath();
    c.moveTo(rim.x - wide, rim.y);
    c.lineTo(rim.x - inside, rim.y);
    c.ellipse(rim.x, rim.y, inside, inside * OPENING, 0, Math.PI, 0, true);
    c.lineTo(rim.x + wide, rim.y);
    c.lineTo(rim.x + wide, middle + high);
    c.lineTo(rim.x - wide, middle + high);
    c.clip();
    this.put(this.things.bin, rim.x, middle, wide, high);
    c.restore();
  }

  /** A soft round shadow on the floor. */
  shadow(x: number, z: number, radius: number, strength: number) {
    const { c } = this;
    const p = this.at({ x, y: 0, z });
    const r = radius * p.scale;
    c.save();
    c.translate(p.x, p.y);
    c.scale(1, 0.28);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(20, 16, 50, ${strength})`);
    g.addColorStop(0.5, `rgba(20, 16, 50, ${strength * 0.6})`);
    g.addColorStop(1, 'rgba(20, 16, 50, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r, 0, 7);
    c.fill();
    c.restore();
  }
  /** `turn` is how far it has tumbled. */
  ball(p: Point, turn: number, size = 1) {
    if (!this.things) return;
    const at = this.at(p);
    const wide = PAPER * at.scale * size * PAPER_WIDE;
    const side = this.things.paper.height;
    const frame = Math.floor((turn / (2 * Math.PI)) * FRAMES) % FRAMES;
    this.c.drawImage(this.things.paper, frame * side, 0, side, side, at.x - wide / 2, at.y - wide / 2, wide, wide);
  }

  /** Half as wide as what you see of the room, that far away. */
  private half(z: number) {
    return this.width / 2 / this.at({ x: 0, y: 0, z }).scale;
  }
  /** The fan stands on the side the wind comes from, and turns as fast as it blows. */
  fan(wind: number, turn: number, z: number) {
    if (!this.things) return;
    const { c } = this;
    const side = wind > 0 ? -1 : 1;
    const x = side * (this.half(z) - 0.42);
    this.shadow(x, z, 0.4, 0.26);
    const head = this.at({ x, y: FAN.up, z });
    const wide = FAN.wide * head.scale;
    c.save();
    c.translate(head.x, head.y);
    c.scale(side, 1);
    this.put(this.things['fan-stand'], 0, FAN.head * head.scale, wide, FAN.high * head.scale);
    c.save();
    // It looks towards the paper, so you see the blades from the side.
    c.scale(FAN.narrow, 1);
    c.rotate(turn);
    this.put(this.things['fan-blades'], 0, 0, wide);
    c.restore();
    this.put(this.things['fan-front'], 0, FAN.head * head.scale, wide, FAN.high * head.scale);
    c.restore();
  }
  /** Air that you can see: it leaves the fan, spreads out, and wavers as it goes. `z` is where the fan is. */
  air({ along, up, near, phase }: Wisp, wind: number, z: number) {
    const { c } = this;
    const way = Math.sign(wind);
    const from = 0.6 - this.half(z);
    const across = this.half(z) - from;
    const head = along * (across + WISP.long);
    const middle: { x: number; y: number; scale: number }[] = [];
    for (let i = 0; i <= WISP.steps; i++) {
      const gone = Math.max(0, head - WISP.long * (1 - i / WISP.steps));
      const spread = Math.min(1, gone / across);
      const y = FAN.up + up * (0.3 + spread) + Math.sin(gone * 3.4 + phase) * 0.07 * spread;
      middle.push(this.at({ x: way * (from + gone), y, z: z - near * spread }));
    }
    const side = (edge: number) => (p: (typeof middle)[number], i: number) =>
      c.lineTo(p.x, p.y + edge * Math.sin((Math.PI * i) / WISP.steps) * WISP.wide * p.scale);
    c.fillStyle = `rgba(${this.studio.air}, ${(this.dark ? 0.4 : 0.85) * Math.sin(Math.PI * Math.min(1, along * 1.02))})`;
    c.beginPath();
    middle.forEach(side(-0.5));
    middle.reverse().forEach((p, i) => side(0.5)(p, WISP.steps - i));
    c.fill();
  }
  /** The wind on the floor in front of the bin: how hard it blows, and an arrow the way it pushes. */
  sign(wind: number, z: number) {
    const { c } = this;
    const { x, y, scale } = this.at({ x: 0, y: 0, z: z - 0.55 });
    const way = Math.sign(wind);
    const long = 0.34 + Math.abs(wind) * 0.13;
    const [size, tip, gap] = [0.2, 0.11, 0.09];
    c.save();
    // In metres, and flat on the floor.
    c.translate(x, y);
    c.scale(scale, scale * 0.55);
    c.fillStyle = c.strokeStyle = this.studio.ink;
    c.font = `600 ${size * 100}px ${this.font}`;
    const words = Math.abs(wind).toFixed(1);
    const wide = c.measureText(words).width / 100;
    // The two of them stand in the middle together.
    const from = (-way * (wide + gap + long)) / 2;
    c.save();
    c.scale(0.01, 0.01);
    c.textAlign = way > 0 ? 'left' : 'right';
    c.textBaseline = 'middle';
    c.fillText(words, from * 100, size * 5);
    c.restore();
    const [a, b] = [from + way * (wide + gap), from + way * (wide + gap + long)];
    c.lineWidth = 0.045;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(a, 0);
    c.lineTo(b, 0);
    c.moveTo(b - way * tip, -tip);
    c.lineTo(b, 0);
    c.lineTo(b - way * tip, tip);
    c.stroke();
    c.restore();
  }
  /** Where a throw would go if the air were still. */
  dots(path: Point[]) {
    const { c } = this;
    path.forEach((p, i) => {
      const at = this.at(p);
      c.fillStyle = `rgba(${this.dark ? '255, 255, 255' : '29, 29, 31'}, ${0.6 * (1 - i / path.length)})`;
      c.beginPath();
      c.arc(at.x, at.y, Math.max(1.6, 0.024 * at.scale), 0, 7);
      c.fill();
    });
  }
}
