// Where a thing is and how large it is, as styles. React uses this to draw it, and a gesture to move it while it is in your hand.
import type { Item } from '../../../../shared/model.ts';

const SIZES = [96, 72, 64, 56, 48, 40, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10];
const LARGEST = { note: 64, shape: 28 };
/** How wide a letter is on average, and how far apart lines are, both compared to the size of the letters. */
const LETTER = 0.55;
const LEADING = 1.24;
export const TEXT_SIZE = 30;
/** The room around words inside a thing, as a share of its shorter side. */
export const PADDING = { note: 0.1, shape: 0.16 };

function linesOf(paragraph: string, letters: number) {
  let lines = 1;
  let used = 0;
  for (const word of paragraph.split(' ')) {
    if (used && used + 1 + word.length > letters) {
      lines++;
      used = word.length;
    } else used += word.length + (used ? 1 : 0);
  }
  return lines;
}
/** The largest size at which these words fit, without cutting a word in two if it can be helped. */
export function sizeToFit(text: string, w: number, h: number, largest: number) {
  const paragraphs = text.split('\n');
  const longest = Math.max(...text.split(/\s/).map((x) => x.length));
  const fits = (size: number) => {
    const letters = Math.floor(w / (size * LETTER));
    return longest <= letters && paragraphs.reduce((n, p) => n + linesOf(p, letters), 0) * size * LEADING <= h;
  };
  return SIZES.find((s) => s <= largest && fits(s)) ?? SIZES.at(-1)!;
}
export function fontOf({ kind, text = '', w, h, fs }: Item, words = text) {
  if (kind === 'text') return fs || TEXT_SIZE;
  if (kind !== 'note' && kind !== 'shape') return 0;
  if (fs) return fs;
  const room = 2 * PADDING[kind] * Math.min(w, h);
  return sizeToFit(words || 'Write something', w - room, h - room, LARGEST[kind]);
}

export const placeOf = (x: number, y: number, turn?: number) => `translate(${x}px, ${y}px)${turn ? ` rotate(${turn}deg)` : ''}`;
export function looksOf(i: Item): Record<string, string> {
  const font = fontOf(i);
  return {
    transform: placeOf(i.x, i.y, i.turn),
    width: i.w ? `${i.w}px` : '',
    height: i.h && i.kind !== 'text' ? `${i.h}px` : '',
    ...(font && { '--fs': `${font}px` }),
    ...((i.kind === 'note' || i.kind === 'shape') && { '--pad': `${Math.round(PADDING[i.kind] * Math.min(i.w, i.h))}px` }),
  };
}
/** Shows a thing as if it were like this, until React draws it again. */
export function wear(el: HTMLElement, i: Item) {
  for (const [name, value] of Object.entries(looksOf(i)))
    if (name.startsWith('--')) el.style.setProperty(name, value);
    else el.style[name as 'transform' | 'width' | 'height'] = value;
}
