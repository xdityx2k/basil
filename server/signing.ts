import crypto from 'node:crypto';

export const sign = (secret: string, raw: string | Buffer) => `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;
export function same(a: unknown, b: unknown) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
export const isSigned = (secret: string, raw: Buffer, header: unknown) => !!secret && same(sign(secret, raw), header ?? '');
