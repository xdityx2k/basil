// What a board does with the clipboard and with files dropped on it.
import { useEffect } from 'react';
import { NOTE_SIZE, pageText } from '../../data/board.ts';
import { upload } from '../../data/pictures.ts';
import { friendly } from '../../data/store.ts';
import { toast } from '../../nav.ts';
import { add, copy, removeAndSay } from './commands.ts';
import { camera, choose, desk, isItem, roomFor, thingOf } from './desk.ts';
import { isListening } from './keys.ts';

const WIDEST = 420;
export async function addPicture(file: File, at: { x: number; y: number } = camera().view) {
  if (!file.type.startsWith('image/')) return;
  toast('Adding your picture');
  try {
    const [img, picture] = await Promise.all([upload(file), createImageBitmap(file)]);
    const scale = Math.min(1, WIDEST / picture.width);
    const [w, h] = [Math.round(picture.width * scale), Math.round(picture.height * scale)];
    const made = add({ kind: 'img', img, w, h, x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) });
    choose([made.id]);
    toast('Picture added');
  } catch (e) {
    toast(friendly(e, 'That picture didn’t upload. Try again.'));
  }
}

const COPIED = 'application/x-basil-board';
const LONGEST = 5000;
/** Several lines from a sheet or a list become several post-its. More than this stays one. */
const MOST = 40;
function pasteWords(text: string) {
  const lines = text.split('\n').flatMap((l) => l.trim() || []);
  const isList = lines.length > 1 && lines.length <= MOST && lines.every((l) => l.length < 140);
  const across = Math.ceil(Math.sqrt(lines.length));
  const start = roomFor(NOTE_SIZE);
  const step = NOTE_SIZE.w + 24;
  const note = (words: string, i: number) =>
    add({
      kind: 'note',
      ...NOTE_SIZE,
      x: start.x + (i % across) * step,
      y: start.y + Math.floor(i / across) * step,
      c: desk().paper,
      text: words.slice(0, LONGEST),
    }).id;
  choose(isList ? lines.map(note) : [note(text, 0)]);
}
export function usePaste(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const onCopy = (e: ClipboardEvent) => {
      const { chosen, may } = desk();
      if (!isListening(e) || !chosen.length) return;
      const texts = chosen.map((id) => thingOf(id)).map((t) => (t && isItem(t) ? t.text : t && pageText(t)));
      e.clipboardData!.setData('text/plain', texts.filter(Boolean).join('\n'));
      e.clipboardData!.setData(COPIED, chosen.join(' '));
      e.preventDefault();
      if (e.type === 'cut' && may.change) removeAndSay(chosen);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!desk().may.change || !isListening(e)) return;
      const data = e.clipboardData!;
      const files = [...data.files];
      const ids = data.getData(COPIED).split(' ').filter(thingOf);
      const text = data.getData('text/plain').trim();
      e.preventDefault();
      if (files.length) files.forEach((f) => void addPicture(f));
      else if (ids.length) choose(copy(ids));
      else if (text) pasteWords(text);
    };
    const stop = new AbortController();
    document.addEventListener('copy', onCopy, stop);
    document.addEventListener('cut', onCopy, stop);
    document.addEventListener('paste', onPaste, stop);
    return () => stop.abort();
  }, [on]);
}
