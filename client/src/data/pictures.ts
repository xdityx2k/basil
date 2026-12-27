// Pictures. Lists and boards only ever load a small copy; the full picture loads when a design is opened.
import { useEffect, useState } from 'react';
import type { Round } from '../../../shared/model.ts';
import { Friendly, get } from './store.ts';

/** Only ever show pictures and links that are safe to show. */
export const safeImg = (u?: string) => (u && /^(img\/|\/_blob\/|\/files\/|blob:)[\w.:\-/]+$/.test(u) ? u : '');
export const safeLink = (u?: string) => (u && /^https:\/\//.test(u) ? u : '');

export const fullPicture = (r?: Round) => safeImg(r?.wide) || safeImg(r?.img);
export function smallPicture(r?: Pick<Round, 'thumb' | 'img'>) {
  const src = safeImg(r?.thumb) || safeImg(r?.img);
  // The example pictures come with their small copies.
  return src.replace(/^img\/([\w-]+)\.\w+$/, 'img/small/$1.webp');
}

/* Small copies are fetched straight away, up to a point, so a board is complete the moment it is shown. */
const EARLY = 80;
const early = new Set<string>();
export const isEarly = (src: string) => early.has(src) || (early.size < EARLY && !!early.add(src));

/* A large picture takes a moment to arrive and to unpack. Until then its small copy is shown in the same place, so nothing is ever empty. */
interface Held {
  image: HTMLImageElement;
  isReady: boolean;
  wait: Promise<void>;
}
/** The browser keeps a picture unpacked while someone holds on to it. These are the last few. */
const KEPT = 24;
const held = new Map<string, Held>();
/** Gets a picture ready before it is shown, such as when the mouse reaches what opens it. */
export async function warm(src: string) {
  if (!src) return;
  let it = held.get(src);
  held.delete(src);
  if (!it) {
    const image = Object.assign(new Image(), { src });
    const mine: Held = { image, isReady: false, wait: image.decode().then(() => void (mine.isReady = true)) };
    it = mine;
  }
  held.set(src, it);
  if (held.size > KEPT) held.delete(held.keys().next().value!);
  // One that failed is tried again the next time.
  await it.wait.catch(() => held.delete(src));
}
export const warmDesign = (r?: Round) => void warm(fullPicture(r));

/** Whether all of these can be drawn this instant. It gets them ready, and says so when they are. */
export function useWarm(srcs: string[]) {
  const all = srcs.join(' ');
  const [done, setDone] = useState('');
  const isReady = done === all || srcs.every((src) => held.get(src)?.isReady);
  useEffect(() => {
    if (isReady) return;
    let isHere = true;
    void Promise.all(all.split(' ').map(warm)).then(() => isHere && setDone(all));
    return () => void (isHere = false);
  }, [all, isReady]);
  return isReady;
}

const WIDTH = 640;
async function shrink(file: Blob) {
  const big = await createImageBitmap(file);
  if (big.width <= WIDTH && file.size < 80_000) return null;
  const width = Math.min(WIDTH, big.width);
  const scale = width / big.width;
  // Long phone screens are only ever shown from the top.
  const height = Math.min(Math.round(big.height * scale), width * 2.5);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(big, 0, 0, big.width, height / scale, 0, 0, width, height);
  big.close();
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
}
async function thumbOf(file: Blob) {
  // Without a small copy the full picture is used, so a failure here is never worth stopping for.
  const small = await shrink(file).catch(() => null);
  return small && get().backend.upload ? await get().backend.upload!(small).catch(() => '') : '';
}

export async function upload(file: Blob) {
  const send = get().backend.upload;
  if (!send) throw new Friendly('Pictures can’t be added here. Ask for edit access.');
  return send(file);
}
/** Uploads a design with its small copy. */
export async function uploadDesign(file: Blob): Promise<Partial<Round>> {
  const [img, thumb] = await Promise.all([upload(file), thumbOf(file)]);
  return { img, thumb, wide: '' };
}
/** Adds a small copy to a picture that is already saved. */
export async function withThumb(img: string): Promise<Partial<Round>> {
  const file = await fetch(img)
    .then((r) => (r.ok ? r.blob() : null))
    .catch(() => null);
  return { img, thumb: file ? await thumbOf(file) : '' };
}
