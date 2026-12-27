// Stickers for design talk. Each is drawn on its own 100-unit-wide sheet, with a white edge like a cut-out sticker.
import type { ReactNode } from 'react';
import { REACTION_IDS, REACTIONS } from '../../../../shared/model.ts';

interface Sticker {
  name: string;
  /** Its size on the board, and the sheet it is drawn on. */
  w: number;
  h: number;
  art: ReactNode;
}
const INK = '#1d1d1f';
const shape = (name: string, d: string, fill: string, face?: ReactNode): Sticker => ({
  name,
  w: 100,
  h: 100,
  art: (
    <>
      <path d={d} fill="#fff" stroke="#fff" strokeWidth="13" strokeLinejoin="round" />
      <path d={d} fill={fill} />
      {face}
    </>
  ),
});
const words = (text: string, fill: string, ink = INK): Sticker => {
  const w = Math.round(text.length * 15.5 + 44);
  return {
    name: text,
    w,
    h: 62,
    art: (
      <>
        <rect x="3" y="3" width={w - 6} height="56" rx="28" fill="#fff" />
        <rect x="8" y="8" width={w - 16} height="46" rx="23" fill={fill} />
        <text x={w / 2} y="40" textAnchor="middle" fontSize="26" fontWeight="700" letterSpacing="-0.6" fill={ink}>
          {text}
        </text>
      </>
    ),
  };
};
const line = (d: string, stroke = '#fff', width = 10) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);
const DISC = 'M50 12a38 38 0 1 0 0 76 38 38 0 0 0 0-76Z';

const DRAWN: Record<string, Sticker> = {
  heart: shape(
    'Heart',
    'M50 86C24 66 12 52 12 36c0-13 9-22 20-22 8 0 14 4 18 11 4-7 10-11 18-11 11 0 20 9 20 22 0 16-12 30-38 50Z',
    '#ff4d6d',
    line('M28 34c1-4 4-6 8-6', '#ffb3c0', 6),
  ),
  star: shape(
    'Star',
    'm50 11 12 25 27 4-20 19 5 27-24-13-24 13 5-27-20-19 27-4Z',
    '#ffc531',
    <>
      <circle cx="42" cy="48" r="3.6" fill={INK} />
      <circle cx="58" cy="48" r="3.6" fill={INK} />
      {line('M43 57c4 5 10 5 14 0', INK, 3.6)}
    </>,
  ),
  check: shape('Yes', DISC, '#2fb457', line('m33 51 12 12 23-26')),
  no: shape('No', DISC, '#f0483e', line('M37 37l26 26M63 37 37 63')),
  question: shape(
    'Question',
    DISC,
    '#8a63f0',
    <>
      {line('M39 41c0-8 5-12 11-12s12 4 12 11c0 9-12 9-12 18', '#fff', 8)}
      <circle cx="50" cy="70" r="5.2" fill="#fff" />
    </>,
  ),
  eyes: shape(
    'Looking',
    'M31 22c11 0 17 11 19 22 2-11 8-22 19-22 13 0 20 13 20 28S82 78 69 78c-9 0-15-5-19-13-4 8-10 13-19 13-13 0-20-13-20-28s7-28 20-28Z',
    INK,
    <>
      <ellipse cx="31" cy="50" rx="14" ry="21" fill="#fff" />
      <ellipse cx="69" cy="50" rx="14" ry="21" fill="#fff" />
      <circle cx="36" cy="55" r="8" fill={INK} />
      <circle cx="74" cy="55" r="8" fill={INK} />
    </>,
  ),
  fire: shape(
    'Fire',
    'M52 10c4 14 27 25 27 49 0 17-13 29-29 29S21 76 21 60c0-12 7-19 12-27 3 6 5 9 9 11 1-12 3-24 10-34Z',
    '#ff7a2f',
    <path d="M51 48c3 8 13 13 13 24 0 8-6 13-14 13s-14-5-14-13c0-7 4-10 7-15 2 3 3 4 5 5 0-5 1-10 3-14Z" fill="#ffd34d" />,
  ),
  cursor: shape('Mine', 'M22 16 82 46 56 55 45 82Z', '#2f80f7'),
  ship: words('Ship it', '#baf26b'),
  love: words('Love this', '#ffb4d0'),
  why: words('Why?', '#c9b8ff'),
  simpler: words('Simpler', '#a9dcff'),
  pixel: words('1px off', '#ffd95a'),
  pop: words('Make it pop', INK, '#fff'),
};

const emoji = (face: string, name: string): Sticker => ({
  name,
  w: 84,
  h: 84,
  art: (
    <text x="42" y="66" textAnchor="middle" fontSize="68">
      {face}
    </text>
  ),
});
export const EMOJI = Object.fromEntries(REACTION_IDS.map((id) => [`e-${id}`, emoji(REACTIONS[id], id)]));
export const STICKERS: Record<string, Sticker> = { ...DRAWN, ...EMOJI };
export const STICKER_IDS = Object.keys(DRAWN);
export const EMOJI_IDS = Object.keys(EMOJI);
export const stickerSize = (id: string) => STICKERS[id] ?? STICKERS.heart!;

export const StickerArt = ({ id }: { id: string }) => {
  const s = STICKERS[id];
  return s ? (
    <svg viewBox={`0 0 ${s.w} ${s.h}`} role="img" aria-label={s.name}>
      {s.art}
    </svg>
  ) : null;
};
/** Every sticker to pick from, drawn ones first. */
export const StickerTray = ({ on, onPick }: { on?: string; onPick: (id: string) => void }) => (
  <div className="stickers">
    {[STICKER_IDS, EMOJI_IDS].map((ids, i) => (
      <div key={i}>
        {ids.map((id) => (
          <button type="button" key={id} aria-label={STICKERS[id]!.name} aria-pressed={id === on} onClick={() => onPick(id)}>
            <StickerArt id={id} />
          </button>
        ))}
      </div>
    ))}
  </div>
);
