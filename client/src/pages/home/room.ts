// Draws paper toss: a room with a bin some way off, a fan, and the paper. Places are in metres, `z` away from you.
// The pictures come from tools/toss.py, which looks into its room with the same eye.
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
  c.fillStyle = 'rgba(24, 32, 88, 0.42)';
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}
/** Fetched once, however often the game is opened. */
const looks = new Map<boolean, Promise<{ room: Picture; things: Things }>>();
function lookOf(dark: boolean) {
  let look = looks.get(dark);
  if (!look) {
    look = (async () => {
      const [room, ...images] = await Promise.all([dark ? 'night' : 'day', ...NAMES].map(load));
      return {
        room: room!,
        things: Object.fromEntries(NAMES.map((name, i) => [name, dark ? dimmed(images[i]!) : images[i]!])) as Things,
      };
    })();
    looks.set(dark, look);
    look.catch(() => looks.delete(dark));
  }
  return look;
}

export class Room {
  dark = false;
  width = 0;
  height = 0;
  private c: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  private back = document.createElement('canvas');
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
  }
  /** Gets the pictures for this time of day, and paints the room once, because it never changes. */
  async furnish() {
    const { dark } = this;
    const { room, things } = await lookOf(dark);
    if (dark !== this.dark || !this.width) return;
    this.things = things;
    const c = this.back.getContext('2d')!;
    const shape = room.width / room.height;
    const high = Math.max(this.height, this.width / shape);
    c.drawImage(room, (this.width - high * shape) / 2, (this.height - high) * HORIZON, high * shape, high);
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

  /** The fan stands on the side the wind comes from, and turns as fast as it blows. */
  fan(wind: number, turn: number, z: number) {
    if (!this.things) return;
    const { c } = this;
    const side = wind > 0 ? -1 : 1;
    const half = this.width / 2 / this.at({ x: 0, y: 0, z }).scale;
    const x = side * (half - 0.42);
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
  /** Wind you can see. `along` goes from 0 to 1 as a streak crosses the room. */
  streak(along: number, y: number, z: number, wind: number) {
    const { c } = this;
    const half = this.width / 2 / this.at({ x: 0, y: 0, z }).scale;
    const x = Math.sign(wind) * (along * 2 - 1) * half;
    const long = 0.2 + Math.abs(wind) * 0.16;
    const [a, b] = [this.at({ x, y, z }), this.at({ x: x - Math.sign(wind) * long, y, z })];
    const g = c.createLinearGradient(b.x, 0, a.x, 0);
    const ink = this.dark ? '200, 215, 255' : '255, 255, 255';
    g.addColorStop(0, `rgba(${ink}, 0)`);
    g.addColorStop(1, `rgba(${ink}, ${0.9 * Math.sin(Math.PI * along)})`);
    c.strokeStyle = g;
    c.lineWidth = 2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(b.x, b.y);
    c.lineTo(a.x, a.y);
    c.stroke();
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
