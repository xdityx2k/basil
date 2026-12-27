import type { DragEndEvent } from '@dnd-kit/core';

const last = { x: 0, y: 0 };
addEventListener('pointerup', (e) => Object.assign(last, { x: e.clientX, y: e.clientY }), true);

/** The `data-drop` something was let go on. The library only knows where it was a frame ago, so a quick throw would miss. */
export function letGoOn({ over }: DragEndEvent): string | undefined {
  for (const e of document.elementsFromPoint(last.x, last.y)) {
    const place = e.closest<HTMLElement>('[data-drop]');
    if (place) return place.dataset.drop;
  }
  return over ? String(over.id) : undefined;
}
