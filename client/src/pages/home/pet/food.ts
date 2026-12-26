// What each pet likes to eat, made from a few simple shapes.
import {
  BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  type Material,
} from 'three';
import type { PetKind } from '../../../../../shared/model.ts';

type Place = Partial<Record<'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz' | 'sx' | 'sy' | 'sz', number>>;

/** Everything is small enough to hold in the mouth. `free` gives its memory back. */
export function makeFood(kind: PetKind) {
  const food = new Group();
  const made: (Material | BufferGeometry)[] = [];
  const add = (geometry: BufferGeometry, color: string, p: Place = {}) => {
    const material = new MeshStandardMaterial({ color, roughness: 0.5 });
    const mesh = new Mesh(geometry, material);
    made.push(geometry, material);
    mesh.castShadow = true;
    mesh.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
    mesh.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
    mesh.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    food.add(mesh);
  };
  const ball = (r: number) => new SphereGeometry(r, 24, 18);
  const side = Math.PI / 2;
  switch (kind) {
    case 'cat': {
      const blue = '#7fa3c4';
      add(ball(0.15), blue, { sx: 1.5, sy: 0.85, sz: 0.5 });
      add(new ConeGeometry(0.12, 0.18, 24), blue, { x: 0.27, rz: side, sz: 0.35 });
      add(ball(0.13), '#e4eef5', { x: -0.02, y: -0.045, sx: 1.35, sy: 0.6, sz: 0.56 });
      add(ball(0.02), '#1c1c1e', { x: -0.14, y: 0.025, z: 0.055 });
      add(ball(0.02), '#1c1c1e', { x: -0.14, y: 0.025, z: -0.055 });
      break;
    }
    case 'dog': {
      const bone = '#f1e6d2';
      add(new CapsuleGeometry(0.052, 0.3, 8, 20), bone, { rz: side });
      for (const x of [-0.18, 0.18]) for (const y of [-0.055, 0.055]) add(ball(0.078), bone, { x, y });
      break;
    }
    case 'rabbit':
      add(new CapsuleGeometry(0.075, 0.12, 8, 24), '#ee7f2d', { x: 0.03, rz: side });
      add(new ConeGeometry(0.078, 0.26, 24), '#ee7f2d', { x: -0.14, rz: side });
      for (const [y, rz] of [
        [0.035, -1.1],
        [0, -side],
        [-0.035, -2.05],
      ] as const)
        add(new CapsuleGeometry(0.022, 0.13, 6, 12), '#4d9950', { x: 0.21, y, rz });
      break;
    case 'fox':
      for (const [x, y] of [
        [-0.09, -0.03],
        [0.09, -0.03],
        [0, 0.09],
      ] as const) {
        add(ball(0.098), '#c73550', { x, y });
        add(ball(0.03), '#8f1f38', { x, y: y - 0.01, z: 0.085 });
      }
      add(ball(0.09), '#4d9950', { x: 0.07, y: 0.2, rz: 0.5, sx: 1.1, sy: 0.35, sz: 0.6 });
      break;
  }
  return { food, free: () => made.forEach((x) => x.dispose()) };
}

export function heartShape() {
  const s = new Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.75, 0, -0.5, 0.6, 0, 0.25);
  s.bezierCurveTo(0.5, 0.6, 0.75, 0, 0, -0.5);
  return new ExtrudeGeometry(s, { depth: 0.1, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 5, curveSegments: 16 });
}
