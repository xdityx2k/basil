// Reads a pet from its file, made by tools/pets.py, and puts its parts together.
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  QuadraticBezierCurve3,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Material,
} from 'three';
import type { PetKind } from '../../../../../shared/model.ts';

type Triple = [number, number, number];
type Slot = [start: number, length: number];
type PartName = 'body' | 'lying' | 'head' | 'ear' | 'tail';
interface About {
  parts: Record<PartName, Record<'position' | 'normal' | 'color' | 'index', Slot> & { thin?: Slot; round?: Slot }>;
  ears: { at: Triple; tilt: number; turn: number };
  eyes: { at: Triple; r: number; iris: string; slit?: number };
  mouth: Triple;
  /** Where it is, and how big. */
  nose: [...Triple, number];
}

/** Sitting up, or lying down: where the neck and the tail are. */
export const POSES = {
  sitting: { neck: new Vector3(0, 1.1, 0.1), tail: new Vector3(0, 0.22, -0.36) },
  lying: { neck: new Vector3(0, 0.5, 0.34), tail: new Vector3(0, 0.17, -0.7) },
};
const COLLARS: Record<PetKind, string> = { cat: '#d8483b', dog: '#2f6fd0', rabbit: '#6b9e63', fox: '#2f3a52' };

export interface PetModel {
  all: Group;
  bodies: { sitting: Mesh; lying: Mesh };
  head: Group;
  ears: Group[];
  tail: Group;
  collar: Group;
  /** What the lids cover. */
  eyes: Group[];
  lids: Mesh[];
  mouth: Mesh;
  smile: Mesh;
  /** The nose, in the head's own space. Food goes here. */
  at: Vector3;
  /** -1 is thin, 1 is round. */
  setShape(weight: number): void;
  free(): void;
}

export async function loadPet(kind: PetKind): Promise<PetModel> {
  const file = await fetch(`pets/${kind}.bin`).then((r) => {
    if (!r.ok) throw new Error(`No ${kind}`);
    return r.arrayBuffer();
  });
  const size = new DataView(file).getUint32(0, true);
  const about: About = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size)));
  const start = 4 + size;

  const geometry = (name: PartName) => {
    const part = about.parts[name];
    const g = new BufferGeometry();
    const scaled = (slot: Slot, from: Int16Array | Int8Array, by: number) =>
      new BufferAttribute(
        Float32Array.from(from.subarray(0, slot[1]), (v) => v / by),
        3,
      );
    const small = (slot: Slot) => new Int8Array(file, start + slot[0], slot[1]);
    g.setAttribute('position', scaled(part.position, new Int16Array(file, start + part.position[0], part.position[1]), 8192));
    g.setAttribute('normal', new BufferAttribute(small(part.normal), 3, true));
    const colour = new Float32Array(part.color[1]);
    const c = new Color();
    new Uint8Array(file, start + part.color[0], part.color[1]).forEach((v, i, all) => {
      if (i % 3 === 0) c.setRGB(v / 255, all[i + 1]! / 255, all[i + 2]! / 255, SRGBColorSpace).toArray(colour, i);
    });
    g.setAttribute('color', new BufferAttribute(colour, 3));
    g.setIndex(new BufferAttribute(new Uint16Array(file, start + part.index[0], part.index[1]), 1));
    if (part.thin && part.round) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = [part.thin, part.round].map((slot) => scaled(slot, small(slot), 384));
    }
    return g;
  };

  // Soft and a little fuzzy at the edges, like a felt toy.
  const coat = new MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.82,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: new Color(kind === 'cat' ? '#6d6d78' : '#ffe9d0'),
  });
  const made: (Material | BufferGeometry)[] = [coat];
  const keep = <T extends Material | BufferGeometry>(x: T) => (made.push(x), x);
  const solid = (g: BufferGeometry, m: Material) => {
    const mesh = new Mesh(keep(g), m);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const plain = (color: string, roughness = 0.5) => keep(new MeshStandardMaterial({ color, roughness }));

  const all = new Group();
  const bodies = { sitting: solid(geometry('body'), coat), lying: solid(geometry('lying'), coat) };
  const head = new Group();
  const skull = solid(geometry('head'), coat);
  head.add(skull);

  const ear = geometry('ear');
  const ears = [1, -1].map((side) => {
    const g = new Group();
    const { at, tilt, turn } = about.ears;
    g.position.set(at[0] * side, at[1], at[2]);
    g.rotation.set(0, turn * side, -tilt * side);
    g.add(solid(side > 0 ? ear : mirrored(ear), coat));
    head.add(g);
    return g;
  });

  const dark = plain('#3a2626', 0.7);
  const { r, iris, slit } = about.eyes;
  const glass = keep(new MeshPhysicalMaterial({ map: eyeTexture(iris, !!slit), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 }));
  const ball = keep(new SphereGeometry(r, 32, 24));
  const dome = keep(new SphereGeometry(r * 1.09, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2));
  const coatPlain = keep(new MeshPhysicalMaterial({ color: lidColour(kind), roughness: 0.85, side: 2 }));
  const spark = keep(new SphereGeometry(r * 0.24, 12, 10));
  const white = plain('#ffffff', 0.2);
  white.emissive = new Color('#ffffff');
  const rim = keep(new TorusGeometry(r * 1.08, r * 0.085, 8, 40));
  const lids: Mesh[] = [];
  const eyes = [1, -1].map((side) => {
    const g = new Group();
    const [x, y, z] = about.eyes.at;
    g.position.set(x * side, y, z);
    g.rotation.y = 0.32 * side;
    const eye = new Mesh(ball, glass);
    eye.rotation.y = -Math.PI / 2;
    const light = new Mesh(spark, white);
    light.position.set(-r * 0.3, r * 0.42, r * 0.78);
    const lid = new Mesh(dome, coatPlain);
    const lash = new Mesh(rim, kind === 'cat' ? plain('#8b8992', 0.7) : dark);
    lash.rotation.x = Math.PI / 2;
    lid.add(lash);
    lids.push(lid);
    const seen = new Group();
    seen.add(eye, light);
    g.add(seen, lid);
    head.add(g);
    return seen;
  });

  const [mx, my, mz] = about.mouth;
  const smile = new Mesh(keep(smileLine(kind)), dark);
  smile.position.set(mx, my, mz + 0.012);
  const mouth = new Mesh(keep(new SphereGeometry(0.075, 24, 16)), plain('#8d3b3b', 0.6));
  mouth.position.set(mx, my - 0.035, mz - 0.03);
  const [nx, ny, nz, wide] = about.nose;
  const nose = new Mesh(keep(new SphereGeometry(wide, 32, 20)), plain('#1f1a1a', 0.28));
  nose.scale.set(1.25, 0.82, 0.8);
  nose.position.set(nx, ny, nz);
  head.add(smile, mouth, nose);

  const tail = new Group();
  tail.add(solid(geometry('tail'), coat));

  const collar = new Group();
  const band = solid(new TorusGeometry(0.315, 0.042, 16, 64), plain(COLLARS[kind], 0.55));
  band.rotation.x = Math.PI / 2;
  const tag = solid(
    new SphereGeometry(0.062, 24, 16),
    keep(new MeshStandardMaterial({ color: '#e9c46a', metalness: 0.7, roughness: 0.28 })),
  );
  tag.scale.z = 0.35;
  tag.position.set(0, -0.09, 0.345);
  collar.add(band, tag);
  collar.position.set(0, 0.02, 0.02);
  collar.rotation.x = 0.24;

  all.add(bodies.sitting, bodies.lying, head, tail, collar);
  return {
    all,
    bodies,
    head,
    ears,
    tail,
    collar,
    eyes,
    lids,
    mouth,
    smile,
    at: new Vector3(mx, my + 0.02, mz + 0.05),
    setShape(weight) {
      for (const mesh of [bodies.sitting, bodies.lying, skull]) mesh.morphTargetInfluences = [Math.max(0, -weight), Math.max(0, weight)];
    },
    free() {
      made.forEach((x) => x.dispose());
      glass.map?.dispose();
    },
  };
}

/** Left becomes right. Its triangles are turned around too, or it would be inside out. */
function mirrored(g: BufferGeometry) {
  const out = g.clone();
  for (const name of ['position', 'normal']) {
    const a = out.getAttribute(name);
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const index = out.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  return out;
}

const lidColour = (kind: PetKind) => ({ cat: '#2c2c2f', dog: '#dfa566', rabbit: '#f3e9de', fox: '#df6a28' })[kind];

/** The middle of the picture is the front of the eye. */
function eyeTexture(iris: string, slit: boolean) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 });
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#120d0c';
  c.fillRect(0, 0, 512, 256);
  const glow = c.createRadialGradient(256, 140, 8, 256, 128, 74);
  glow.addColorStop(0, iris);
  glow.addColorStop(0.82, iris);
  glow.addColorStop(1, '#120d0c');
  c.fillStyle = glow;
  c.beginPath();
  c.arc(256, 128, 74, 0, 7);
  c.fill();
  c.fillStyle = '#0b0807';
  c.beginPath();
  c.ellipse(256, 128, slit ? 30 : 47, slit ? 56 : 47, 0, 0, 7);
  c.fill();
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function smileLine(kind: PetKind) {
  const w = kind === 'fox' ? 0.085 : 0.1;
  const back = kind === 'fox' ? 0.12 : 0.05;
  const line = new QuadraticBezierCurve3(new Vector3(-w, 0.015, -back), new Vector3(0, -0.085, 0.04), new Vector3(w, 0.015, -back));
  return new TubeGeometry(line, 24, 0.0095, 8);
}
