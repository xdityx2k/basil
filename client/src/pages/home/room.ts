// Draws paper toss: an office with a bin some way off, a fan, and the paper. Places are in metres, `z` away from you.
export interface Point {
  x: number;
  y: number;
  z: number;
}
export const BIN = { height: 0.72, top: 0.35, bottom: 0.26 };
export const PAPER = 0.13;
const EYE = { height: 1.42, back: 2.3 };
/** The line where the floor meets the wall. */
const WALL = 6.4;

const LIGHT = {
  wall: ['#dbe8fb', '#f3f7ff'],
  skirting: '#ffffff',
  floor: ['#c9b49a', '#e6d3b9'],
  line: 'rgba(110, 80, 40, 0.14)',
  sun: 'rgba(255, 255, 255, 0.5)',
};
const DARK = {
  wall: ['#20243c', '#2f3555'],
  skirting: '#454c74',
  floor: ['#2b2a40', '#3c3a56'],
  line: 'rgba(255, 255, 255, 0.05)',
  sun: 'rgba(150, 170, 255, 0.07)',
};

export class Room {
  dark = false;
  width = 0;
  height = 0;
  private c: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  private back = document.createElement('canvas');
  private paper = crumpled();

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
      canvas.getContext('2d')!.setTransform(sharp, 0, 0, sharp, 0, 0);
    }
    if (this.width) this.paintBack();
  }
  /** Where a place in the room is on the canvas, and how many pixels a metre is there. */
  at({ x, y, z }: Point) {
    const scale = (this.height * 1.32) / (z + EYE.back);
    return { x: this.width / 2 + x * scale, y: this.height * 0.3 + (EYE.height - y) * scale, scale };
  }

  /** The wall and the floor never change, so they are painted once. */
  private paintBack() {
    const c = this.back.getContext('2d')!;
    const look = this.dark ? DARK : LIGHT;
    const floor = this.at({ x: 0, y: 0, z: WALL }).y;
    const [w, h] = [this.width, this.height];
    const shade = (from: number, to: number, [a, b]: string[]) => {
      const g = c.createLinearGradient(0, from, 0, to);
      g.addColorStop(0, a!);
      g.addColorStop(1, b!);
      return g;
    };
    c.fillStyle = shade(0, floor, look.wall);
    c.fillRect(0, 0, w, floor);
    c.fillStyle = shade(floor, h, look.floor);
    c.fillRect(0, floor, w, h - floor);
    c.fillStyle = look.skirting;
    c.fillRect(0, floor - 7, w, 7);
    c.fillStyle = 'rgba(20, 20, 60, 0.13)';
    c.fillRect(0, floor, w, 2);
    // Floorboards, and the light of a window on them.
    c.strokeStyle = look.line;
    c.lineWidth = 1.2;
    c.beginPath();
    for (let x = -9; x <= 9; x += 0.6) {
      const [far, near] = [this.at({ x, y: 0, z: WALL }), this.at({ x, y: 0, z: -0.9 })];
      c.moveTo(far.x, far.y);
      c.lineTo(near.x, near.y);
    }
    c.stroke();
    c.fillStyle = look.sun;
    for (const left of [-1.75, -0.75]) {
      c.beginPath();
      for (const [x, z] of [
        [left, 4.6],
        [left + 0.85, 4.6],
        [left + 1.35, 1.9],
        [left + 0.5, 1.9],
      ]) {
        const p = this.at({ x: x!, y: 0, z: z! });
        c.lineTo(p.x, p.y);
      }
      c.fill();
    }
  }
  clear() {
    this.c.drawImage(this.back, 0, 0, this.width, this.height);
  }

  /** The bin in two parts: things inside it are drawn between them. */
  binBack(z: number) {
    const { c } = this;
    const [foot, rim] = [this.at({ x: 0, y: 0, z }), this.at({ x: 0, y: BIN.height, z })];
    const s = rim.scale;
    this.shadow(0.12, z, BIN.bottom * 1.9, 0.26);
    c.fillStyle = '#15161c';
    oval(c, rim.x, rim.y, BIN.top * s, BIN.top * s * 0.3);
    c.fill();
    const deep = c.createLinearGradient(rim.x - BIN.top * s, 0, rim.x + BIN.top * s, 0);
    deep.addColorStop(0, 'rgba(255,255,255,0.02)');
    deep.addColorStop(1, 'rgba(255,255,255,0.2)');
    c.fillStyle = deep;
    c.fill();
    return foot;
  }
  binFront(z: number) {
    const { c } = this;
    const [foot, rim] = [this.at({ x: 0, y: 0, z }), this.at({ x: 0, y: BIN.height, z })];
    const [r, b] = [BIN.top * rim.scale, BIN.bottom * foot.scale];
    const body = new Path2D();
    body.moveTo(rim.x - r, rim.y);
    body.ellipse(rim.x, rim.y, r, r * 0.3, 0, Math.PI, 0, true);
    body.lineTo(foot.x + b, foot.y);
    body.ellipse(foot.x, foot.y, b, b * 0.26, 0, 0, Math.PI);
    body.closePath();
    const g = c.createLinearGradient(rim.x - r, 0, rim.x + r, 0);
    for (const [at, colour] of [
      [0, '#2f6fe0'],
      [0.22, '#6fa8ff'],
      [0.5, '#3d7ff0'],
      [1, '#1c46a8'],
    ] as const)
      g.addColorStop(at, colour);
    c.fillStyle = g;
    c.fill(body);
    c.save();
    c.clip(body);
    c.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    c.lineWidth = 2;
    for (let i = -4; i <= 4; i++) {
      c.beginPath();
      c.moveTo(rim.x + (i / 4.4) * r, rim.y);
      c.lineTo(foot.x + (i / 4.4) * b, foot.y + b);
      c.stroke();
    }
    c.restore();
    c.lineWidth = Math.max(3, r * 0.075);
    c.strokeStyle = '#a9caff';
    oval(c, rim.x, rim.y, r, r * 0.3);
    c.stroke();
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
  ball(p: Point, turn: number, size = 1) {
    const { c } = this;
    const at = this.at(p);
    const r = PAPER * at.scale * size;
    c.save();
    c.translate(at.x, at.y);
    c.rotate(turn);
    c.drawImage(this.paper, -r * 1.1, -r * 1.1, r * 2.2, r * 2.2);
    c.restore();
  }

  /** The fan stands on the side the wind comes from, and turns as fast as it blows. */
  fan(wind: number, turn: number, z: number) {
    const { c } = this;
    const side = wind > 0 ? -1 : 1;
    const half = this.width / 2 / this.at({ x: 0, y: 0, z }).scale;
    const x = side * (half - 0.36);
    this.shadow(x, z, 0.4, 0.22);
    const [foot, hub] = [this.at({ x, y: 0, z }), this.at({ x, y: 0.86, z })];
    const s = hub.scale;
    c.fillStyle = this.dark ? '#8087a8' : '#ffffff';
    oval(c, foot.x, foot.y, 0.2 * s, 0.06 * s);
    c.fill();
    c.fillRect(foot.x - 0.025 * s, hub.y, 0.05 * s, foot.y - hub.y);
    c.save();
    c.translate(hub.x, hub.y);
    // It looks towards the paper, so you see it from the side.
    c.scale(0.62, 1);
    const r = 0.31 * s;
    c.fillStyle = this.dark ? 'rgba(120, 130, 180, 0.35)' : 'rgba(255, 255, 255, 0.75)';
    c.beginPath();
    c.arc(0, 0, r, 0, 7);
    c.fill();
    c.fillStyle = '#4aa3ff';
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate(turn + (i * Math.PI) / 2);
      c.beginPath();
      c.ellipse(0, -r * 0.5, r * 0.24, r * 0.42, 0.5, 0, 7);
      c.fill();
      c.restore();
    }
    c.strokeStyle = this.dark ? '#a4acd0' : '#aab6d0';
    c.lineWidth = 1.3;
    for (const part of [1, 0.72, 0.42]) {
      c.beginPath();
      c.arc(0, 0, r * part, 0, 7);
      c.stroke();
    }
    c.fillStyle = '#2a6fd6';
    c.beginPath();
    c.arc(0, 0, r * 0.17, 0, 7);
    c.fill();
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
      c.fillStyle = `rgba(${this.dark ? '255, 255, 255' : '29, 29, 31'}, ${0.5 * (1 - i / path.length)})`;
      c.beginPath();
      c.arc(at.x, at.y, Math.max(1.6, 0.024 * at.scale), 0, 7);
      c.fill();
    });
  }
}
function oval(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 7);
}

/** A crumpled sheet, drawn once and turned as it flies: facets that catch the light differently. */
function crumpled() {
  const size = 160;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const c = canvas.getContext('2d')!;
  c.translate(size / 2, size / 2);
  // The same paper every time.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ring = (n: number, r: number, wobble: number) =>
    Array.from({ length: n }, (_, i) => {
      const [angle, far] = [((i + random() * 0.5) / n) * Math.PI * 2, r * (1 - wobble * random())];
      return [Math.cos(angle) * far, Math.sin(angle) * far] as const;
    });
  const [rim, middle, core] = [ring(13, 72, 0.13), ring(9, 47, 0.24), ring(5, 20, 0.3)];
  const facet = (points: (readonly [number, number])[]) => {
    const [x, y] = [0, 1].map((k) => points.reduce((sum, p) => sum + p[k]!, 0) / points.length) as [number, number];
    const light = Math.max(0, Math.min(1, 0.62 - (x * 0.5 + y * 0.75) / 120 + (random() - 0.5) * 0.32));
    const tone = Math.round(188 + light * 67);
    c.fillStyle = c.strokeStyle = `rgb(${tone}, ${tone + 1}, ${Math.min(255, tone + 7)})`;
    c.beginPath();
    points.forEach((p) => c.lineTo(...p));
    c.closePath();
    c.fill();
    c.stroke();
  };
  const between = (outer: (readonly [number, number])[], inner: (readonly [number, number])[]) => {
    const nearest = (p: readonly [number, number]) =>
      inner.reduce((a, b) => (Math.hypot(a[0] - p[0], a[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? a : b));
    outer.forEach((p, i) => {
      const q = outer[(i + 1) % outer.length]!;
      const [a, b] = [nearest(p), nearest(q)];
      facet(a === b ? [p, q, a] : [p, q, b, a]);
    });
  };
  facet(rim);
  between(rim, middle);
  facet(middle);
  between(middle, core);
  facet(core);
  return canvas;
}
