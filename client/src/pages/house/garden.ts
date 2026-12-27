// Where things are in the picture of the garden, as parts of its width and height. They belong to tools/house.py.
import type { World } from '../../pet/world.ts';

/** The picture is this much higher than wide. */
const SHAPE = 0.625;
const PET = 0.232;
const LAWN = { from: 0.1, to: 0.93, y: 0.786 };
const BOWL = { x: 0.432, y: 0.782 };
const DOOR = { x: 0.65, floor: 0.68, scale: 0.78 };
/** Between the bowl and the door: what stays in the middle where there is no room for all of it. */
const MIDDLE = 0.55;

export interface Garden {
  left: number;
  top: number;
  width: number;
  height: number;
  world: World;
}
/** Lays the picture out in a box: `zoom` is how much wider than the box it is, `sink` how much of the lawn is cut off. */
export function gardenIn(box: { width: number; height: number }, zoom: number, sink: number): Garden {
  const width = Math.round(box.width * zoom);
  const height = Math.round(width * SHAPE);
  const left = Math.min(0, Math.max(box.width - width, box.width / 2 - MIDDLE * width));
  const top = Math.round(box.height - height * (1 - sink));
  // It stays where you can see all of it.
  const edge = (PET * width) / 2.6;
  const from = Math.max(LAWN.from * width, edge - left);
  const to = Math.min(LAWN.to * width, box.width - left - edge);
  const at = (x: number, y: number) => ({ x: x * width, y: y * height });
  const world: World = {
    width: Math.round(PET * width),
    ledges: () => [{ from, to, y: LAWN.y * height }],
    floor: () => height * 0.95,
    watch: () => () => {},
    bowl: () => at(BOWL.x, BOWL.y),
    door: () => ({ outside: at(DOOR.x, LAWN.y), inside: at(DOOR.x, DOOR.floor), scale: DOOR.scale }),
  };
  return { left, top, width, height, world };
}
