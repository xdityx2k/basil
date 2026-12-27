// Putting new things on the board.
import type { Item } from '../../../../../shared/model.ts';
import type { Spot } from '../camera.ts';
import { add } from '../commands.ts';
import { camera, choose, desk, FRAME_SIZES, NOTE_SIZES, setDesk } from '../desk.ts';
import { TEXT_SIZE } from '../looks.ts';
import { stickerSize } from '../stickers.tsx';
import { between, showFrame, type Gesture } from './gesture.ts';

const centred = ({ x, y }: Spot, w: number, h: number) => ({ x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h });

/** Puts down what is in your hand, in the middle of the spot. */
export function putDown(kind: 'note' | 'text' | 'sticker', at: Spot) {
  const { paper, noteSize, sticker } = desk();
  if (kind === 'sticker') {
    // It stays in your hand, because one sticker is rarely enough.
    const { w, h } = stickerSize(sticker);
    return void add({ kind, sticker, ...centred(at, w, h), turn: Math.round(Math.random() * 12 - 6) });
  }
  const size = NOTE_SIZES[noteSize];
  const made =
    kind === 'note'
      ? add({ kind, c: paper, text: '', ...centred(at, size, size) })
      : add({ kind, text: '', w: 0, h: 0, x: Math.round(at.x), y: Math.round(at.y - TEXT_SIZE * 0.6) });
  choose([made.id], { editing: made.id });
}
/** Another post-it of the same kind next to this one, ready to be written on. */
export function putNext({ w, h, x, y, c }: Item) {
  const made = add({ kind: 'note', w, h, c, text: '', x: x + w + 24, y });
  setDesk({ chosen: [made.id], editing: made.id });
}

const SMALLEST = 16;
/** A shape or a section as large as you drag it, or of the usual size after a click. */
export function making(e: PointerEvent, kind: 'shape' | 'section', frame: HTMLElement): Gesture {
  let box: DOMRect | undefined;
  return {
    move(m) {
      box = between(e, m);
      if (m.shiftKey) box.width = box.height = Math.max(box.width, box.height);
      showFrame(frame, box);
    },
    end(keep) {
      frame.style.display = 'none';
      if (!keep) return;
      const { zoom } = camera();
      const at = camera().toWorld(box?.x ?? e.clientX, box?.y ?? e.clientY);
      const [w, h] = [Math.round((box?.width ?? 0) / zoom), Math.round((box?.height ?? 0) / zoom)];
      const isDrawn = w > SMALLEST && h > SMALLEST;
      const { shape, fill, frame: size } = desk();
      const usual =
        kind === 'shape' ? { w: 200, h: shape === 'arrow' ? 110 : shape === 'round' || shape === 'rect' ? 120 : 200 } : FRAME_SIZES[size];
      const place = isDrawn ? { x: Math.round(at.x), y: Math.round(at.y), w, h } : centred(at, usual.w, usual.h);
      const made = add({ kind, ...place, text: '', ...(kind === 'shape' ? { shape, c: fill } : { c: 6 }) });
      choose([made.id], { editing: made.id });
    },
  };
}
