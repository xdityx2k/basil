// Paper toss: a bin, a ball of paper and a fan that is always on. Straight at the bin is only right when the air is still.
import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three';

const GRAVITY = 9.8;
const PAPER = 0.125;
const BIN = { height: 0.74, top: 0.36, bottom: 0.27 };
/** How long a throw is in the air until it reaches the height of the bin. */
const FLIGHT = 0.92;
const START = new Vector3(0, 0.2, 0);
const NEAREST = 2.5;
/** Each hit in a row moves the bin away a little. */
const FURTHER = 0.14;
const FURTHEST = 4.4;
/** The strongest wind, as metres a second gained each second. */
const STRONGEST = 2.6;
/** How far a flick must go, in pixels, to count. */
const FLICK = 24;
const REST = 0.7;

export interface TossEvents {
  onThrow?: () => void;
  onLand: (hit: boolean) => void;
  onWind: (wind: number) => void;
}

export class TossGame {
  private canvas: HTMLCanvasElement;
  private events: TossEvents;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(38, 1, 0.1, 30);
  private paper: Mesh;
  /** The shadow under the paper. It fades as the paper rises. */
  private shade: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private bin = new Group();
  private streaks: Mesh[] = [];
  private old: Mesh[] = [];
  private made: (Material | BufferGeometry | CanvasTexture)[] = [];
  private floor: MeshLambertMaterial;
  private speed = new Vector3();
  private spin = new Vector3();
  private state: 'ready' | 'flying' | 'resting' = 'ready';
  private resting = 0;
  private hit = false;
  private touched = false;
  private streak = 0;
  private wind = 0;
  private grown = 1;
  private frame = 0;
  private last = 0;
  private press: { x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement, events: TossEvents) {
    this.canvas = canvas;
    this.events = events;
    const r = (this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }));
    r.setPixelRatio(Math.min(2, devicePixelRatio));

    const key = new DirectionalLight('#fff6e8', 2.4);
    key.position.set(-2.4, 5, 2);
    this.floor = this.keep(new MeshLambertMaterial());
    const floor = new Mesh(this.keep(new PlaneGeometry(30, 30)), this.floor);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(new HemisphereLight('#ffffff', '#c9c2b6', 1.7), key, floor, this.bin);

    this.shade = this.makeShade();
    this.shade.renderOrder = 1;
    this.makeBin();
    const paper = this.keep(new MeshLambertMaterial({ color: '#ffffff', flatShading: true }));
    this.paper = new Mesh(this.keep(crumpled()), paper);
    this.scene.add(this.paper, this.shade);
    const line = this.keep(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }));
    const long = this.keep(new PlaneGeometry(0.5, 0.012));
    for (let i = 0; i < 7; i++) {
      const s = new Mesh(long, line);
      s.position.set((Math.random() - 0.5) * 4, 0.5 + Math.random() * 1.5, -0.8 - Math.random() * 2);
      this.streaks.push(s);
      this.scene.add(s);
    }
    this.camera.position.set(0, 1.36, 2.5);
    this.camera.lookAt(0, 0.56, -2);
    this.look(false);
    this.newBall();
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
  }

  /** The colours of the room. */
  look(dark: boolean) {
    const back = new Color(dark ? '#2b2f3a' : '#cfe3f5');
    this.floor.color.set(dark ? '#353a47' : '#f0dcc0');
    this.scene.background = back;
    this.scene.fog = new Fog(back, 6, 13);
    this.draw();
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.draw();
  }
  start() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
  free() {
    this.stop();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.made.forEach((x) => x.dispose());
    this.renderer.dispose();
  }

  /** Throws towards a point on the canvas, straight through the air as it looks on the screen. `slope` is sideways for each up. */
  toss(slope: number) {
    if (this.state !== 'ready') return;
    const far = -this.bin.position.z;
    const [from, to] = [START, new Vector3(0, BIN.height, -far)].map((p) => this.onScreen(p));
    // Where the line of the flick crosses the height of the bin, and how far that is from its middle.
    const across = to!.x - (from!.x + slope * (from!.y - to!.y));
    const pixel = this.onScreen(new Vector3(1, BIN.height, -far)).x - to!.x;
    this.speed.set(-across / pixel / FLIGHT, (BIN.height - START.y + (GRAVITY * FLIGHT * FLIGHT) / 2) / FLIGHT, -far / FLIGHT);
    this.spin.set(-6, slope * 5, -slope * 8);
    this.state = 'flying';
    this.hit = this.touched = false;
    this.events.onThrow?.();
    this.start();
  }

  private keep<T extends Material | BufferGeometry | CanvasTexture>(x: T) {
    this.made.push(x);
    return x;
  }
  /** A soft round shadow, one unit wide, flat on the floor. */
  private makeShade() {
    const size = 64;
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const c = canvas.getContext('2d')!;
    const g = c.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,.55)');
    g.addColorStop(0.6, 'rgba(0,0,0,.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    const map = this.keep(new CanvasTexture(canvas));
    const material = this.keep(new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    const shade = new Mesh(this.keep(new PlaneGeometry(1, 1)), material);
    shade.rotation.x = -Math.PI / 2;
    return shade;
  }
  private makeBin() {
    const wall = this.keep(new MeshLambertMaterial({ color: '#30343d', side: DoubleSide }));
    const side = this.keep(new LatheGeometry([new Vector2(BIN.bottom, 0.01), new Vector2(BIN.top, BIN.height)], 48));
    const rim = this.keep(new TorusGeometry(BIN.top, 0.022, 12, 56));
    const steel = this.keep(new MeshLambertMaterial({ color: '#c9d1dc' }));
    const body = new Mesh(side, wall);
    const top = new Mesh(rim, steel);
    top.rotation.x = Math.PI / 2;
    top.position.y = BIN.height;
    const base = new Mesh(this.keep(new CircleGeometry(BIN.bottom, 40)), wall);
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.02;
    const band = new Mesh(this.keep(new CylinderGeometry(BIN.top * 0.955, BIN.top * 0.935, 0.05, 48, 1, true)), steel);
    band.position.y = BIN.height * 0.74;
    const under = this.makeShade();
    under.scale.setScalar(1.25);
    under.position.set(0.16, 0.004, 0.02);
    this.bin.add(body, top, base, band, under);
    this.bin.position.z = -NEAREST;
  }
  private onScreen(p: Vector3) {
    const at = p.clone().project(this.camera);
    return new Vector2(((at.x + 1) / 2) * this.canvas.clientWidth, ((1 - at.y) / 2) * this.canvas.clientHeight);
  }

  private onDown = (e: PointerEvent) => {
    if (this.state !== 'ready') return;
    this.canvas.setPointerCapture(e.pointerId);
    this.press = { x: e.clientX, y: e.clientY };
  };
  private onUp = (e: PointerEvent) => {
    if (!this.press) return;
    const [x, up] = [e.clientX - this.press.x, this.press.y - e.clientY];
    this.press = null;
    if (up > FLICK && Math.abs(x) < up * 2.5) this.toss(x / up);
  };
  private onCancel = () => (this.press = null);

  private newBall() {
    this.state = 'ready';
    this.grown = 0;
    this.paper.position.copy(START);
    this.paper.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    this.speed.set(0, 0, 0);
    this.wind = Math.round((Math.random() * 2 - 1) * STRONGEST * 10) / 10;
    this.streaks.forEach((s) => (s.visible = this.wind !== 0));
    this.events.onWind(this.wind);
  }
  private land(hit: boolean) {
    this.state = 'resting';
    this.resting = REST;
    this.streak = hit ? this.streak + 1 : 0;
    // What was thrown stays where it fell, for a while.
    const left = this.paper.clone();
    this.old.push(left);
    this.scene.add(left);
    if (this.old.length > 6) this.scene.remove(this.old.shift()!);
    this.paper.visible = false;
    this.events.onLand(hit);
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const passed = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    // Small steps, so nothing fast slips through the rim.
    for (let left = passed; left > 0; left -= 0.006) this.step(Math.min(left, 0.006));
    this.draw();
  };
  private draw() {
    const { x, y, z } = this.paper.position;
    this.shade.position.set(x + y * 0.22, 0.006, z - y * 0.05);
    this.shade.scale.setScalar(this.paper.scale.x * (2.6 + y * 1.4));
    this.shade.material.opacity = this.paper.visible && !this.hit ? Math.max(0.12, 1 - y * 0.55) : 0;
    this.renderer.render(this.scene, this.camera);
  }
  private step(dt: number) {
    const far = NEAREST + Math.min(FURTHEST - NEAREST, this.streak * FURTHER);
    if (this.state !== 'flying') {
      const by = (-far - this.bin.position.z) * Math.min(1, dt * 7);
      this.bin.position.z += by;
      this.old.forEach((p) => p.userData.in && (p.position.z += by));
    }
    this.streaks.forEach((s) => {
      s.position.x += this.wind * dt * 0.8;
      if (Math.abs(s.position.x) > 2.4) s.position.x = -Math.sign(this.wind) * 2.4;
      s.scale.x = 0.3 + Math.abs(this.wind) * 0.35;
    });
    this.grown = Math.min(1, this.grown + dt * 5);
    this.paper.scale.setScalar(PAPER * Math.max(0.01, 1 - (1 - this.grown) ** 3));
    if (this.state === 'resting') {
      this.resting -= dt;
      if (this.resting > 0) return;
      this.paper.visible = true;
      this.newBall();
    }
    if (this.state === 'flying') this.fly(dt);
  }

  private fly(dt: number) {
    const { position: p } = this.paper;
    const v = this.speed;
    const wasAbove = p.y > BIN.height;
    v.y -= GRAVITY * dt;
    if (!this.touched && !this.hit) v.x += this.wind * dt;
    p.addScaledVector(v, dt);
    this.paper.rotation.x += this.spin.x * dt;
    this.paper.rotation.z += this.spin.z * dt;

    const [dx, dz] = [p.x, p.z - this.bin.position.z];
    const off = Math.hypot(dx, dz);
    const wall = BIN.bottom + ((BIN.top - BIN.bottom) * Math.min(BIN.height, p.y)) / BIN.height;
    if (this.hit) {
      // Inside, it bounces between the walls and settles.
      if (off > wall - PAPER) this.turn(dx, dz, off, -0.35, wall - PAPER);
      if (p.y < PAPER) {
        p.y = PAPER;
        v.multiplyScalar(0.3);
        v.y = Math.abs(v.y);
        if (v.length() < 0.25) {
          this.land(true);
          this.old.at(-1)!.userData.in = true;
        }
      }
      return;
    }
    if (wasAbove && p.y <= BIN.height && off < BIN.top - PAPER * 0.45) {
      this.hit = true;
      v.set(v.x * 0.35, v.y * 0.6, v.z * 0.35);
      return;
    }
    // The rim is round, so what touches it goes away from the nearest point on it.
    const rim = off ? new Vector3((dx / off) * BIN.top, BIN.height, (dz / off) * BIN.top + this.bin.position.z) : null;
    const away = rim && p.clone().sub(rim);
    if (away && away.length() < PAPER && v.dot(away) < 0) {
      this.touched = true;
      away.normalize();
      p.copy(rim).addScaledVector(away, PAPER);
      v.addScaledVector(away, -1.45 * v.dot(away)).multiplyScalar(0.8);
    } else if (p.y < BIN.height && off < wall + PAPER && off > wall - PAPER) {
      this.touched = true;
      this.turn(dx, dz, off, -0.4, wall + PAPER);
    }
    if (p.y < PAPER) {
      p.y = PAPER;
      v.set(v.x * 0.55, Math.abs(v.y) * 0.32, v.z * 0.55);
      this.spin.multiplyScalar(0.5);
      this.touched = true;
      if (v.length() < 0.35) this.land(false);
    }
    if (p.z < -9 || Math.abs(p.x) > 6) this.land(false);
  }
  /** Sends the paper back from the wall of the bin, and keeps it `at` that distance from the middle. */
  private turn(dx: number, dz: number, off: number, bounce: number, at: number) {
    const [nx, nz] = [dx / (off || 1), dz / (off || 1)];
    const { position: p } = this.paper;
    const into = this.speed.x * nx + this.speed.z * nz;
    const outside = at > off;
    if (outside ? into < 0 : into > 0) {
      this.speed.x += nx * into * (bounce - 1);
      this.speed.z += nz * into * (bounce - 1);
    }
    p.x = nx * at;
    p.z = this.bin.position.z + nz * at;
  }
}

/** A ball of paper, one unit in size: a sphere with every corner pushed in or out. */
function crumpled() {
  const g = new IcosahedronGeometry(1, 4);
  const at = g.getAttribute('position');
  const p = new Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    // The same corner appears in several triangles, so the push has to follow from where it is.
    const key = Math.sin(Math.round(p.x * 50) * 12.9 + Math.round(p.y * 50) * 78.2 + Math.round(p.z * 50) * 37.7) * 43758.5;
    p.multiplyScalar(0.84 + 0.2 * (key - Math.floor(key)));
    at.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}
