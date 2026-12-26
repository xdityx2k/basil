// The pet, alive: it breathes, blinks, looks at you, eats, plays with its ball, likes being stroked, and sleeps.
import {
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { PetKind } from '../../../../../shared/model.ts';
import { heartShape, makeFood } from './food.ts';
import { loadPet, POSES, type PetModel } from './model.ts';

export interface Feeling {
  /** -1 is thin, 1 is round. */
  weight: number;
  /** 0 is starving, 1 is full. */
  full: number;
  asleep: boolean;
}

/** How long one bite takes, in seconds. */
const BITE = 0.42;
const FLIGHT = 0.55;
const SMALLER: Partial<Record<PetKind, number>> = { rabbit: 0.86 };

/** A value that follows another, softly and with a little bounce. */
class Spring {
  speed = 0;
  value: number;
  target: number;
  stiff: number;
  damp: number;
  constructor(start: number, stiff = 90, damp = 13) {
    this.stiff = stiff;
    this.damp = damp;
    this.value = this.target = start;
  }
  step(dt: number) {
    this.speed += ((this.target - this.value) * this.stiff - this.speed * this.damp) * dt;
    this.value += this.speed * dt;
    return this.value;
  }
}

interface Meal {
  food: ReturnType<typeof makeFood>;
  bites: number;
  size: number;
  since: number;
  from: Vector3;
  done: () => void;
}
interface Bit {
  mesh: Mesh;
  speed: Vector3;
  left: number;
  kind: 'heart' | 'crumb';
}

export class PetStage {
  private canvas: HTMLCanvasElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(24, 1, 0.1, 50);
  private pet?: PetModel;
  private kind?: PetKind;
  private feeling: Feeling = { weight: 0, full: 0.6, asleep: false };
  private meals: Meal[] = [];
  private bits: Bit[] = [];
  private ball: Mesh;
  private ballSpeed = new Vector3();
  private playing = false;
  private frame = 0;
  private last = 0;
  private time = 0;
  private stroked = 0;
  private strokes = 0;
  private nextLook = 2;
  private nextBlink = 1;
  private nextTwitch = 3;
  private pointer: { x: number; y: number } | null = null;
  private lying = false;
  private shadow: Mesh;
  private heart = heartShape();
  private red = new MeshStandardMaterial({ color: '#ef4b64', roughness: 0.35 });
  private crumb = new SphereGeometry(0.022, 8, 6);
  private s = {
    yaw: new Spring(0, 60, 12),
    pitch: new Spring(0, 60, 12),
    roll: new Spring(0, 60, 11),
    ears: new Spring(0, 150, 11),
    squash: new Spring(0, 210, 13),
    hop: new Spring(0, 160, 14),
    weight: new Spring(0, 14, 8),
    lids: new Spring(0, 300, 34),
    mouth: new Spring(0, 260, 26),
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const r = (this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }));
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;

    const key = new DirectionalLight('#fff4e4', 2.6);
    key.position.set(-2.5, 4, 3.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -1 });
    const rim = new DirectionalLight('#dfe9ff', 1.6);
    rim.position.set(3, 2.5, -3);
    this.shadow = softShadow();
    this.ball = new Mesh(new SphereGeometry(0.17, 32, 24), new MeshStandardMaterial({ color: '#f2c94c', roughness: 0.45 }));
    this.ball.castShadow = true;
    this.ball.position.set(1.02, 0.17, 0.62);
    this.scene.add(new HemisphereLight('#ffffff', '#cbb9a4', 1.5), key, rim, this.shadow, this.ball);
    this.camera.position.set(0, 1.62, 6.7);
    this.camera.lookAt(0, 0.96, 0);
  }

  async show(kind: PetKind) {
    if (kind === this.kind) return;
    this.kind = kind;
    const pet = await loadPet(kind);
    if (this.kind !== kind) return pet.free();
    if (this.pet) {
      this.scene.remove(this.pet.all);
      this.pet.free();
    }
    this.pet = pet;
    this.scene.add(pet.all);
    this.setPose(this.lying);
    this.s.squash.speed = 4;
    this.s.hop.speed = 5;
  }
  feel(f: Feeling) {
    this.feeling = f;
    this.s.weight.target = Math.max(-1, Math.min(1, f.weight));
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Tall or wide, the whole pet stays in the picture.
    this.camera.fov = Math.min(48, w < h ? 24 * (h / w) : 24);
    this.camera.updateProjectionMatrix();
  }
  start() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.draw);
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Where the pointer is, from -1 to 1 across the picture. null: gone. */
  look(at: { x: number; y: number } | null) {
    this.pointer = at;
  }
  /** A stroke across the head. Enough of them and it purrs. */
  stroke() {
    if (this.meals.length) return;
    this.stroked = 0.9;
    if (++this.strokes % 14 === 0) this.love(1);
  }
  poke() {
    this.s.squash.speed = -3.4;
    this.s.hop.speed = this.lying ? 0.6 : 3.4;
    this.s.ears.speed = 9;
    this.s.roll.speed = Math.random() < 0.5 ? 3 : -3;
  }
  throwBall() {
    this.playing = true;
    this.ballSpeed.set(-2.1 - Math.random() * 0.5, 5.4, 0.1);
  }
  isOnBall(x: number, y: number) {
    const p = this.ball.position.clone().project(this.camera);
    return Math.hypot((p.x - x) * this.camera.aspect, p.y - y) < 0.2;
  }
  isOnPet(x: number, y: number) {
    return Math.abs(x) * this.camera.aspect < 0.5 && y > -0.75 && y < 0.78;
  }
  /** Food flies in from where you let go of it. `size` is 1, 2 or 3. */
  feed(size: number, from: { x: number; y: number }) {
    return new Promise<void>((done) => {
      if (!this.kind) return done();
      const food = makeFood(this.kind);
      const start = new Vector3(from.x, from.y, 0.9).unproject(this.camera);
      const ray = start.sub(this.camera.position).normalize();
      food.food.scale.setScalar(0.55 + size * 0.3);
      this.meals.push({
        food,
        bites: [2, 3, 5][size - 1] ?? 2,
        size,
        since: -1,
        from: this.camera.position.clone().addScaledVector(ray, 5.6),
        done,
      });
    });
  }
  free() {
    this.stop();
    this.pet?.free();
    this.kind = undefined;
    this.meals.forEach((m) => (m.food.free(), m.done()));
    this.heart.dispose();
    this.crumb.dispose();
    this.renderer.dispose();
  }

  private love(n: number) {
    for (let i = 0; i < n; i++) {
      const mesh = new Mesh(this.heart, this.red);
      mesh.position.set((Math.random() - 0.5) * 0.7, (this.lying ? 1.1 : 1.75) + i * 0.12, 0.5);
      mesh.scale.setScalar(0);
      this.throwBit({ mesh, kind: 'heart', left: 1.5 + i * 0.15, speed: new Vector3((Math.random() - 0.5) * 0.3, 0.55, 0) });
    }
  }
  private throwBit(b: Bit) {
    this.bits.push(b);
    this.scene.add(b.mesh);
  }
  private setPose(lying: boolean) {
    const p = this.pet!;
    this.lying = lying;
    const pose = lying ? POSES.lying : POSES.sitting;
    p.bodies.sitting.visible = !lying;
    p.bodies.lying.visible = lying;
    p.head.position.copy(pose.neck);
    p.collar.position.copy(pose.neck);
    p.tail.position.copy(pose.tail);
  }

  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    const calm = !this.meals.length && !this.playing && !this.bits.length && this.stroked <= 0;
    // Half the frames are enough while nothing much happens, and a quarter while it sleeps.
    const gap = calm ? (this.feeling.asleep ? 60 : 30) : 0;
    if (now - this.last < gap) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.pet) return;
    this.time += dt;
    this.live(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private live(dt: number) {
    const { s, time: t, feeling: f } = this;
    const pet = this.pet!;
    const meal = this.meals[0];
    const loved = this.stroked > 0;
    const asleep = f.asleep && !meal && !loved && !this.playing;
    const weak = f.full < 0.12 && !meal;
    const hungry = f.full < 0.35;
    if ((asleep || weak) !== this.lying) {
      this.setPose(asleep || weak);
      s.squash.speed = -4;
    }

    /* Where it looks */
    this.nextLook -= dt;
    if (this.playing) {
      const p = this.ball.position;
      s.yaw.target = Math.atan2(p.x, 2.4) * 1.2;
      s.pitch.target = -(p.y - 1) * 0.4;
    } else if (meal) {
      s.yaw.target = s.pitch.target = 0;
    } else if (this.pointer && !asleep) {
      s.yaw.target = Math.max(-0.85, Math.min(0.85, this.pointer.x * 0.62));
      s.pitch.target = Math.max(-0.4, Math.min(0.42, -(this.pointer.y - 0.25) * 0.42));
    } else if (this.nextLook < 0) {
      this.nextLook = 1.6 + Math.random() * 4;
      s.yaw.target = (Math.random() - 0.5) * (weak ? 0.3 : 1.1);
      s.pitch.target = (Math.random() - 0.4) * 0.24;
    }
    s.roll.target = loved ? Math.sin(t * 3) * 0.12 + 0.1 : asleep ? 0.12 : 0;
    const droop = asleep ? 0.2 : weak ? 0.24 : hungry && !this.pointer ? 0.16 : 0;

    /* Eyes and ears */
    this.nextBlink -= dt;
    if (this.nextBlink < -0.12) this.nextBlink = 1.6 + Math.random() * 3.6;
    const shut = asleep || loved || this.nextBlink < 0 || (meal && meal.since > FLIGHT);
    s.lids.target = shut ? 1 : weak ? 0.62 : hungry ? 0.26 : 0;
    this.nextTwitch -= dt;
    if (this.nextTwitch < 0) {
      this.nextTwitch = 2 + Math.random() * 5;
      if (!asleep) s.ears.speed += 5;
    }
    s.ears.target = loved ? 0.3 : weak || asleep ? 0.42 : hungry ? 0.18 : 0;
    this.stroked -= dt;

    if (this.playing) this.moveBall(dt);
    if (meal) this.eat(meal, dt);
    else s.mouth.target = loved ? 0.35 : 0;
    this.moveBits(dt);

    for (const x of Object.values(s)) x.step(dt);

    /* Everything into place */
    const breath = Math.sin(t * (asleep ? 1.5 : 2.4)) * (asleep ? 0.02 : 0.011);
    const squash = s.squash.value * 0.1 + breath;
    const small = (this.kind && SMALLER[this.kind]) ?? 1;
    const hop = Math.max(0, s.hop.value);
    pet.all.scale.set(small * (1 - squash * 0.6), small * (1 + squash), small * (1 - squash * 0.6));
    pet.all.position.y = hop * 0.55;
    pet.all.rotation.y = -0.2 + s.yaw.value * 0.18;
    this.shadow.scale.setScalar((1 + s.weight.value * 0.14) * (1 - hop * 0.35));
    pet.setShape(s.weight.value);
    pet.head.rotation.set(s.pitch.value + droop + breath * 1.4, s.yaw.value, s.roll.value);
    if (this.lying) pet.head.position.y = POSES.lying.neck.y - (asleep || weak ? 0.1 : 0);
    pet.ears.forEach((ear, i) => {
      const side = i ? -1 : 1;
      ear.children[0]!.rotation.set(s.ears.value * -0.35, 0, -side * s.ears.value * 0.75);
    });
    // Closed, the edge of the lid makes the line of a sleeping eye.
    pet.lids.forEach((lid) => {
      lid.visible = s.lids.value > 0.08;
      lid.rotation.x = -1 + s.lids.value * 1.45;
    });
    pet.eyes.forEach((eye) => (eye.visible = s.lids.value < 0.8));
    pet.mouth.scale.setScalar(Math.max(0.001, s.mouth.value));
    pet.smile.visible = s.mouth.value < 0.25;
    const wag = asleep ? 0 : weak ? 0.03 : loved || meal || this.playing ? 0.42 : hungry ? 0.07 : 0.16;
    const pace = loved || meal || this.playing ? 11 : 2.2;
    pet.tail.rotation.set(0, Math.sin(t * pace) * wag, Math.sin(t * pace * 0.5) * wag * 0.25);
  }

  private eat(meal: Meal, dt: number) {
    const { food } = meal.food;
    const pet = this.pet!;
    if (meal.since < 0) {
      this.scene.add(food);
      meal.since = 0;
    }
    meal.since += dt;
    const mouth = pet.head.localToWorld(pet.at.clone());
    if (meal.since < FLIGHT) {
      const k = meal.since / FLIGHT;
      food.position.lerpVectors(meal.from, mouth, k * k * (3 - 2 * k));
      food.position.y += Math.sin(k * Math.PI) * 0.35;
      food.rotation.z = (1 - k) * 4;
      this.s.mouth.target = k > 0.35 ? 1.25 : 0;
      this.s.pitch.target = -0.14;
      return;
    }
    const chewed = (meal.since - FLIGHT) / BITE;
    const before = (meal.since - dt - FLIGHT) / BITE;
    food.position.copy(mouth);
    food.rotation.z = 0;
    food.scale.setScalar((0.55 + meal.size * 0.3) * Math.max(0.001, 1 - Math.ceil(chewed) / meal.bites));
    this.s.mouth.target = Math.sin(chewed * Math.PI * 2) > 0 ? 0.95 : 0.25;
    if (Math.floor(chewed) !== Math.floor(before) || before < 0) {
      this.s.squash.speed -= 1.1;
      this.s.pitch.speed += 1.6;
      const material = (food.children[0] as Mesh).material;
      for (let i = 0; i < 5; i++) {
        const mesh = new Mesh(this.crumb, material);
        mesh.position.copy(mouth);
        this.throwBit({ mesh, kind: 'crumb', left: 0.7, speed: new Vector3((Math.random() - 0.5) * 1.6, 0.6 + Math.random(), 0.5) });
      }
    }
    if (chewed < meal.bites) return;
    this.meals.shift();
    this.scene.remove(food);
    setTimeout(meal.food.free, 1500);
    this.s.hop.speed = 2 + meal.size;
    this.love(meal.size + 1);
    meal.done();
  }

  private moveBall(dt: number) {
    const { position: p } = this.ball;
    const v = this.ballSpeed;
    v.y -= 11 * dt;
    p.addScaledVector(v, dt);
    this.ball.rotation.z -= v.x * dt * 4;
    // Over its head, it jumps and sends the ball back with its nose.
    if (v.x < 0 && p.x < 0.15) {
      v.set(1.55, 3.6, 0.1);
      this.s.hop.speed = 4.4;
      this.s.squash.speed = 4;
      if (Math.random() < 0.4) this.love(1);
    }
    if (p.y < 0.17) {
      p.y = 0.17;
      v.y *= -0.55;
      v.x *= 0.7;
    }
    if (p.x > 1.02) {
      p.x = 1.02;
      v.x = 0;
    }
    if (p.y < 0.2 && Math.abs(v.y) < 0.5 && Math.abs(v.x) < 0.12) {
      this.playing = false;
      this.home();
    }
  }
  private home() {
    this.ball.position.set(1.02, 0.17, 0.62);
  }
  private moveBits(dt: number) {
    this.bits = this.bits.filter((b) => {
      b.left -= dt;
      b.mesh.position.addScaledVector(b.speed, dt);
      if (b.kind === 'crumb') b.speed.y -= 5 * dt;
      else {
        const age = Math.min(1, (1.6 - b.left) * 4);
        b.mesh.scale.setScalar(0.15 * Math.max(0, Math.min(age, b.left * 2.5)));
        b.mesh.rotation.y = Math.sin(b.left * 5) * 0.6;
      }
      if (b.left > 0) return true;
      this.scene.remove(b.mesh);
      return false;
    });
  }
}

/** A round, blurred shadow on the floor. */
function softShadow() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(12,6,0,.5)');
  g.addColorStop(0.55, 'rgba(12,6,0,.24)');
  g.addColorStop(1, 'rgba(12,6,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const mesh = new Mesh(
    new CircleGeometry(1.12, 48),
    new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false, color: new Color('#ffffff') }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0.05, 0.004, 0.04);
  return mesh;
}
