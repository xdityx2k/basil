// A board drawn very small: only the shape and colour of what is on it.
import { memo } from 'react';
import type { Item } from '../../../../shared/model.ts';
import { PAGE_SIZE, PAPERS, placePages, useThings } from '../../data/board.ts';
import { safeImg } from '../../data/pictures.ts';
import { around } from './camera.ts';
import { FILLS, PENS } from './desk.ts';
import { readPoints, strokeOf } from './ink.ts';
import { boxOfLine } from './lines.ts';
import { fontOf } from './looks.ts';
import { StickerArt, STICKERS } from './stickers.tsx';

/** Text sizes itself, so its room is guessed from its length. */
const sizeOf = (i: Item) =>
  i.kind === 'text' ? { w: i.w || Math.min(900, (i.text?.length ?? 4) * fontOf(i) * 0.5), h: fontOf(i) * 1.3 } : { w: i.w, h: i.h };

export const Sketch = memo(function Sketch({ board }: { board: string }) {
  const { items, pages } = useThings(board);
  const find = (id: string) => {
    const i = items.find((x) => x.id === id);
    return i && { x: i.x, y: i.y, ...sizeOf(i) };
  };
  return (
    <>
      {items
        .toSorted((a, b) => a.z - b.z)
        .map((i) => (
          <Dab key={i.id} item={i} find={find} />
        ))}
      {placePages(pages).map(({ note, x, y }) => (
        <rect key={note.id} className="k-page" x={x} y={y} width={PAGE_SIZE.w} height={PAGE_SIZE.h} rx={12} />
      ))}
    </>
  );
});
function Dab({ item: i, find }: { item: Item; find: Parameters<typeof boxOfLine>[1] }) {
  const { w, h } = sizeOf(i);
  const at = { x: i.x, y: i.y, width: w, height: h };
  switch (i.kind) {
    case 'section':
      return <rect {...at} rx={16} className="k-section" fill={PAPERS[i.c ?? 0]} />;
    case 'note':
      return <rect {...at} rx={5} fill={PAPERS[i.c ?? 0]} />;
    case 'shape':
      return <rect {...at} rx={i.shape === 'oval' ? w / 2 : 16} className="k-shape" fill={FILLS[i.c ?? 0]} />;
    case 'img':
      return <image {...at} href={safeImg(i.img)} preserveAspectRatio="xMidYMid slice" />;
    case 'card':
      return <rect {...at} rx={14} className="k-page" />;
    case 'comment':
      return null;
    case 'draw':
      return (
        <path
          d={strokeOf(readPoints(i.pts))}
          transform={`translate(${i.x} ${i.y})`}
          className={`ink b-${i.brush ?? 'pen'}`}
          stroke={PENS[i.c ?? 0]}
          strokeWidth={i.thick ?? 4}
        />
      );
    case 'line': {
      const b = boxOfLine(i, find);
      const [a, z] = [find(i.from?.i ?? '') ?? i.from!, find(i.to?.i ?? '') ?? i.to!];
      const rises = z.x > a.x !== z.y > a.y;
      return (
        <path d={`M${b.x} ${rises ? b.y + b.h : b.y}L${b.x + b.w} ${rises ? b.y : b.y + b.h}`} className="ink" stroke={PENS[i.c ?? 0]} />
      );
    }
    case 'sticker':
      return STICKERS[i.sticker ?? ''] ? (
        <svg {...at}>
          <StickerArt id={i.sticker!} />
        </svg>
      ) : null;
    case 'text':
      return <rect x={i.x} y={i.y + 8} width={w} height={h - 16} rx={8} className="k-text" />;
  }
}

/** The whole board in a frame. */
export function BoardSketch({ board }: { board: string }) {
  const { items, pages } = useThings(board);
  const all = [
    ...items.filter((i) => i.kind !== 'line' && i.kind !== 'comment').map((i) => ({ x: i.x, y: i.y, ...sizeOf(i) })),
    ...placePages(pages).map(({ x, y }) => ({ x, y, ...PAGE_SIZE })),
  ];
  if (!all.length) return <span className="sketch" />;
  const { x, y, w, h } = around(all);
  const edge = Math.max(w, h) * 0.07;
  return (
    <span className="sketch">
      <svg viewBox={`${x - edge} ${y - edge} ${w + edge * 2} ${h + edge * 2}`} aria-hidden="true">
        <Sketch board={board} />
      </svg>
    </span>
  );
}
