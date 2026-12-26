// What a board does with the keyboard, the clipboard and files dropped on it.
import { useEffect } from 'react';
import { NOTE_SIZE, pageText, redo, undo } from '../../data/board.ts';
import { upload } from '../../data/pictures.ts';
import { friendly } from '../../data/store.ts';
import { toast, useUi } from '../../nav.ts';
import { add, boxes, camera, copy, desk, hold, isItem, moveBy, remove, roomFor, setDesk, thingOf, type Tool } from './desk.ts';
import { open } from './gestures.ts';

const WIDEST = 420;
export async function addPicture(file: File, at = camera().middle) {
  if (!file.type.startsWith('image/')) return;
  toast('Adding your picture');
  try {
    const [img, picture] = await Promise.all([upload(file), createImageBitmap(file)]);
    const scale = Math.min(1, WIDEST / picture.width);
    const [w, h] = [Math.round(picture.width * scale), Math.round(picture.height * scale)];
    const made = add({ kind: 'img', img, w, h, x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) });
    setDesk({ chosen: [made.id] });
    toast('Picture added');
  } catch (e) {
    toast(friendly(e, 'That picture didn’t upload. Try again.'));
  }
}
const isTyping = (e: Event) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as Element).tagName);
/** The board has the keyboard unless something is open over it. */
const isListening = (e: Event) =>
  !isTyping(e) && !useUi.getState().draft && !useUi.getState().searching && !document.querySelector('.drawer');
const COPIED = 'application/x-basil-board';

export function usePaste(on: boolean, mayChange: boolean) {
  useEffect(() => {
    if (!on) return;
    const onCopy = (e: ClipboardEvent) => {
      const { chosen } = desk();
      if (!isListening(e) || !chosen.length) return;
      const texts = chosen.map((id) => thingOf(id)).map((t) => (t && isItem(t) ? t.text : t && pageText(t)));
      e.clipboardData!.setData('text/plain', texts.filter(Boolean).join('\n'));
      e.clipboardData!.setData(COPIED, chosen.join(' '));
      e.preventDefault();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!mayChange || !isListening(e)) return;
      const data = e.clipboardData!;
      const files = [...data.files];
      const copied = data.getData(COPIED);
      const text = data.getData('text/plain').trim();
      e.preventDefault();
      if (files.length) return files.forEach((f) => void addPicture(f));
      if (copied) return setDesk({ chosen: copy(copied.split(' ')) });
      if (!text) return;
      const made = add({ kind: 'note', ...NOTE_SIZE, ...roomFor(NOTE_SIZE), c: desk().paper, text: text.slice(0, 5000) });
      setDesk({ tool: 'select', chosen: [made.id] });
    };
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
    };
  }, [on, mayChange]);
}

const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  h: 'hand',
  n: 'note',
  t: 'text',
  r: 'shape',
  l: 'line',
  p: 'pen',
  s: 'sticker',
  f: 'section',
};
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
export function useKeys(on: boolean, mayChange: boolean) {
  useEffect(() => {
    if (!on) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isListening(e) || e.altKey) return;
      const { chosen } = desk();
      const key = e.key.toLowerCase();
      const command = e.metaKey || e.ctrlKey;
      const arrow = ARROWS[e.key];
      const act = (): (() => void) | undefined => {
        if (key === 'escape') return () => hold('select');
        if (command && key === 'a') return () => setDesk({ tool: 'select', chosen: boxes().map((b) => b.id) });
        if (command && (key === '=' || key === '+')) return () => camera().zoomTo(1.25);
        if (command && key === '-') return () => camera().zoomTo(0.8);
        if (key === 'h') return () => hold('hand');
        if (key === 'v') return () => hold('select');
        if (!mayChange) return;
        if (command && key === 'z') return e.shiftKey ? redo : undo;
        if (command && key === 'd') return () => setDesk({ chosen: copy(chosen) });
        if (command) return;
        if (e.shiftKey && e.code === 'Digit1') return () => camera().fit(boxes());
        if (key in TOOL_KEYS) return () => hold(TOOL_KEYS[key]!);
        if (!chosen.length) return;
        if (key === 'backspace' || key === 'delete') return () => removeAndSay(chosen);
        if (key === 'enter') return () => open(chosen[0]!, true);
        if (arrow) {
          const step = e.shiftKey ? 10 : 1;
          return () => moveBy(chosen, { x: arrow[0] * step, y: arrow[1] * step });
        }
      };
      const run = act();
      if (!run) return;
      e.preventDefault();
      run();
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, [on, mayChange]);
}
export function removeAndSay(ids: string[]) {
  remove(ids);
  toast(ids.length > 1 ? `${ids.length} things deleted` : 'Deleted', 'Undo', undo);
}
