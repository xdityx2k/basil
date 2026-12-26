// Uploaded and captured pictures, kept as files next to the database.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Config } from './config.ts';
import { Problem } from './db.ts';

export const PICTURE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

/** Read from the bytes, never taken from the sender. */
function kindOf(b: Buffer) {
  const text = (from: number, to: number) => b.toString('latin1', from, to);
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (text(0, 4) === 'GIF8') return 'gif';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp';
  throw new Problem(400, 'Use a PNG, JPG, WebP or GIF picture.');
}

export function pictures(cfg: Config) {
  const dir = cfg.memory ? fs.mkdtempSync(path.join(os.tmpdir(), 'basil-')) : path.join(cfg.dataDir, 'files');
  fs.mkdirSync(dir, { recursive: true });
  return {
    async save(b: Buffer) {
      const name = `${crypto.randomBytes(16).toString('hex')}.${kindOf(b)}`;
      await fs.promises.writeFile(path.join(dir, name), b, { flag: 'wx' });
      return `/files/${name}`;
    },
    async open(name: string) {
      const type = PICTURE_TYPES[/^[0-9a-f]{32}\.(png|jpg|gif|webp)$/.exec(name)?.[1] ?? ''];
      const file = type && (await fs.promises.readFile(path.join(dir, name)).catch(() => null));
      if (!type || !file) throw new Problem(404, 'There’s nothing here.');
      return { type, file };
    },
  };
}
