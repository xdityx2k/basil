// What you can pick up, at the bottom of the board.
import { useRef } from 'react';
import { SHAPES } from '../../../../shared/model.ts';
import { makePage, PAGE_SIZE, PAPERS } from '../../data/board.ts';
import { go } from '../../nav.ts';
import { cx, IconButton } from '../../parts/basics.tsx';
import { FileInput } from '../../parts/FileInput.tsx';
import type { SymbolName } from '../../parts/icons.tsx';
import { FILLS, hold, PENS, roomFor, setDesk, useDesk, type Tool } from './desk.ts';
import { addPicture } from './input.ts';
import { StickerArt, STICKERS } from './stickers.tsx';

export function Tools({ board }: { board: string }) {
  const { tool, paper, ink, fill, shape, sticker } = useDesk();
  const file = useRef<HTMLInputElement>(null);
  const button = (id: Tool, name: string, icon: SymbolName) => (
    <IconButton
      icon={icon}
      size={21}
      label={name}
      className={cx(tool === id && 'on')}
      aria-pressed={tool === id}
      onClick={() => hold(id)}
    />
  );
  return (
    <>
      <div className="tools">
        {tool === 'note' && <Colours of={PAPERS} on={paper} onPick={(c) => setDesk({ paper: c })} />}
        {(tool === 'pen' || tool === 'line') && <Colours of={PENS} on={ink} onPick={(c) => setDesk({ ink: c })} />}
        {tool === 'shape' && (
          <div className="tray">
            {SHAPES.map((s) => (
              <IconButton
                key={s}
                icon={s}
                label={s}
                className={cx(s === shape && 'on')}
                aria-pressed={s === shape}
                onClick={() => setDesk({ shape: s })}
              />
            ))}
            <i />
            <Swatches of={FILLS} on={fill} onPick={(c) => setDesk({ fill: c })} />
          </div>
        )}
        {tool === 'sticker' && (
          <div className="tray stickers">
            {Object.entries(STICKERS).map(([id, s]) => (
              <button type="button" key={id} aria-label={s.name} aria-pressed={id === sticker} onClick={() => setDesk({ sticker: id })}>
                <StickerArt id={id} />
              </button>
            ))}
          </div>
        )}
        <div className="tray main" role="toolbar" aria-label="Tools">
          {button('select', 'Select (V)', 'cursor')}
          {button('hand', 'Move around (H)', 'hand')}
          <i />
          <button
            type="button"
            className={cx('make', tool === 'note' && 'on')}
            aria-label="Post-it (N)"
            title="Post-it (N)"
            aria-pressed={tool === 'note'}
            onClick={() => hold('note')}
          >
            <span className="mini-note" style={{ background: PAPERS[paper] }} />
          </button>
          {button('text', 'Text (T)', 'text')}
          {button('shape', 'Shape (R)', 'shapes')}
          {button('line', 'Connector (L)', 'connector')}
          {button('pen', 'Pen (P)', 'pen')}
          {button('section', 'Section (F)', 'section')}
          <button
            type="button"
            className={cx('make', tool === 'sticker' && 'on')}
            aria-label="Stickers (S)"
            title="Stickers (S)"
            aria-pressed={tool === 'sticker'}
            onClick={() => hold('sticker')}
          >
            <StickerArt id={STICKERS[sticker]!.w === 100 ? sticker : 'heart'} />
          </button>
          <i />
          <IconButton icon="picture" size={21} label="Picture" onClick={() => file.current!.click()} />
          <IconButton
            icon="page"
            size={21}
            label="Page, for longer notes"
            onClick={() => go(`notes/${makePage(board, roomFor(PAGE_SIZE)).id}`)}
          />
        </div>
      </div>
      <FileInput ref={file} onPick={addPicture} />
    </>
  );
}

interface ColourProps {
  of: string[];
  on: number;
  onPick: (i: number) => void;
}
const Colours = (props: ColourProps) => (
  <div className="tray">
    <Swatches {...props} />
  </div>
);
const Swatches = ({ of, on, onPick }: ColourProps) =>
  of.map((c, i) => (
    <button
      type="button"
      key={c}
      className={cx('swatch', i === on && 'on')}
      style={{ background: c }}
      aria-label={`Colour ${i + 1}`}
      aria-pressed={i === on}
      onClick={() => onPick(i)}
    />
  ));
