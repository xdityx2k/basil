// Draws Basil's icons and saves them to client/public/icons. Run it with: npm run icons
//
// Each icon is a coloured tile, some solid shapes, and shapes made of glass on top. The glass is real: the browser blurs what lies
// behind it. That is slow to do live, so it happens once, here, and the app only ever shows finished pictures.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const OUT = process.argv[2] ?? fileURLToPath(new URL('../client/public/icons', import.meta.url));
const SIZE = 512;
const SAVED = 192;

/* Shapes, as SVG paths on a 512 grid */
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const box = (x, y, w, h, r) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const squircle = (() => {
  const points = Array.from({ length: 180 }, (_, i) => {
    const a = (i / 180) * 2 * Math.PI;
    const side = (v) => 256 + 248 * Math.sign(v) * Math.abs(v) ** (2 / 5);
    return `${side(Math.cos(a)).toFixed(1)} ${side(Math.sin(a)).toFixed(1)}`;
  });
  return `M${points.join('L')}Z`;
})();
const ticket = (x, y, w, h) =>
  `M${x + 30} ${y}h${w - 60}a30 30 0 0 1 30 30v${h / 2 - 58}a28 28 0 0 0 0 56v${h / 2 - 58}a30 30 0 0 1 -30 30h${-(w - 60)}a30 30 0 0 1 -30 -30v${-(h / 2 - 58)}a28 28 0 0 0 0 -56v${-(h / 2 - 58)}a30 30 0 0 1 30 -30Z`;
const bubble =
  'M176 122h160a78 78 0 0 1 78 78v74a78 78 0 0 1-78 78h-76l-62 54c-12 10-26 4-26-12v-42a78 78 0 0 1-74-78v-74a78 78 0 0 1 78-78Z';
const cloud = 'M150 398a76 76 0 0 1-8-151a104 104 0 0 1 196-34a92 92 0 0 1 30 185Z';
const leaf = 'M112 372C84 220 188 112 400 108C412 312 306 420 154 392Z';
const spark = 'M256 96c14 104 56 146 160 160c-104 14-146 56-160 160c-14-104-56-146-160-160c104-14 146-56 160-160Z';

let count = 0;
const paint = (d, from, to, extra = '') => {
  const id = `p${count++}`;
  return `<svg viewBox="0 0 512 512" ${extra}><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><path d="${d}" fill="url(#${id})"/></svg>`;
};
const line = (d, color, width) =>
  `<svg viewBox="0 0 512 512"><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** Glass: a soft shadow, the blurred world behind it, a clear tint, and light caught along its edge. */
const glass = (d, { tint = '255,255,255', top = 0.62, bottom = 0.2, blur = 16, turn = '' } = {}) => {
  const id = `g${count++}`;
  return `<div class="layer" style="transform:${turn || 'none'}">
    <svg viewBox="0 0 512 512" style="filter:blur(13px);opacity:.3;transform:translateY(12px)"><path d="${d}" fill="#000"/></svg>
    <div class="layer" style="clip-path:path('${d}');backdrop-filter:blur(${blur}px) saturate(1.7) brightness(1.08);background:linear-gradient(168deg,rgba(${tint},${top}),rgba(${tint},${bottom}))"></div>
    <svg viewBox="0 0 512 512"><defs><clipPath id="${id}"><path d="${d}"/></clipPath>
      <linearGradient id="${id}l" x1=".15" y1="0" x2=".85" y2="1"><stop stop-color="#fff"/><stop offset=".34" stop-color="#fff" stop-opacity=".25"/><stop offset=".68" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity=".95"/></linearGradient></defs>
      <g clip-path="url(#${id})"><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="30" style="filter:blur(9px)"/><path d="${d}" fill="none" stroke="url(#${id}l)" stroke-width="9"/></g></svg></div>`;
};

const ICONS = {
  today: ['#6ec3ff', '#1b74ee', paint(circle(318, 190, 98), '#ffe27a', '#ff9d2e') + glass(cloud)],
  inbox: [
    '#58b0ff',
    '#2149d8',
    paint(box(150, 104, 212, 210, 30), '#ffffff', '#d3e5ff') +
      line('M192 164h128M192 208h84', '#8db7f2', 18) +
      glass('M98 262h84c14 0 20 8 26 22c8 20 22 30 48 30s40-10 48-30c6-14 12-22 26-22h84v88a56 56 0 0 1-56 56h-204a56 56 0 0 1-56-56Z'),
  ],
  tickets: [
    '#4a4a55',
    '#141418',
    `<div class="layer" style="transform:rotate(-14deg) translate(-22px,-26px)">${paint(ticket(116, 152, 280, 172), '#b18cff', '#6a3df0')}</div>` +
      glass(ticket(116, 176, 280, 172), { turn: 'rotate(9deg) translate(14px,20px)', top: 0.66, bottom: 0.24 }),
  ],
  reviews: [
    '#ff8fb4',
    '#ea2f68',
    paint(box(206, 226, 210, 174, 46), '#ffe0ea', '#ffb0c8') +
      glass(bubble, { turn: 'translate(-18px,-14px) scale(.92)' }) +
      line('M178 224l44 44l86-92', '#fff', 34),
  ],
  notes: [
    '#ffe07a',
    '#ffab1f',
    `<div class="layer" style="transform:rotate(-10deg) translate(-20px,-10px)">${paint(box(118, 118, 236, 236, 34), '#ff8d6b', '#f4512f')}</div>` +
      glass(box(150, 150, 244, 244, 36), { turn: 'rotate(7deg)', top: 0.72, bottom: 0.3 }) +
      line('M206 300c20-58 44-58 44-14s24 46 46-4s38-30 44-4', '#c4470f', 20),
  ],
  team: [
    '#5fe0c0',
    '#0f9a86',
    paint(box(112, 128, 190, 62, 31), '#ffffff', '#d5fff4') +
      paint(box(222, 322, 178, 62, 31), '#063f3a', '#0a5a51') +
      glass(box(150, 218, 226, 76, 38), { top: 0.7, bottom: 0.3 }) +
      paint(circle(189, 256, 24), '#ffffff', '#ffffff'),
  ],
  settings: [
    '#c9ccd4',
    '#7d818d',
    line('M124 188h264M124 324h264', 'rgba(38,41,51,.55)', 26) +
      glass(circle(322, 188, 62), { top: 0.92, bottom: 0.5 }) +
      glass(circle(194, 324, 62), { top: 0.92, bottom: 0.5 }),
  ],
  basil: [
    '#c8f08a',
    '#3f9b3c',
    `<div class="layer" style="transform:translate(70px,-30px) scale(.7) rotate(34deg);transform-origin:256px 256px">${paint(leaf, '#2f8a3a', '#145c29')}</div>` +
      glass(leaf, { turn: 'translate(-14px,24px) scale(.88)' }) +
      line('M138 392C186 322 250 254 340 196', 'rgba(255,255,255,.85)', 14),
  ],
  tomato: [
    '#ff8a70',
    '#dd2a1c',
    paint(circle(256, 284, 128), '#ff5a3c', '#b3120c') +
      glass('M256 176c40-22 142-24 142 96c0 88-70 138-142 138s-142-50-142-138c0-120 102-118 142-96Z', { top: 0.44, bottom: 0.1 }) +
      paint(
        'M256 190c-30 26-70 24-92 4c30-4 48-14 60-30c-14-10-22-26-22-44c24 4 42 16 54 34c12-18 30-30 54-34c0 18-8 34-22 44c12 16 30 26 60 30c-22 20-62 22-92-4Z',
        '#56c65a',
        '#1f7d32',
      ),
  ],
  agents: ['#a7a2ff', '#5136e6', paint(circle(360, 158, 40), '#ffd2f1', '#ff83d2') + glass(spark, { top: 0.8, bottom: 0.3 })],
  whatsapp: [
    '#6df08c',
    '#12b24a',
    glass('M256 104a150 150 0 1 1-70 283l-78 22l22-76a150 150 0 0 1 126-229Z', { top: 0.5, bottom: 0.16 }) +
      paint(
        'M204 176c10-6 20-4 26 8l16 34c4 10 2 16-6 24l-10 12c14 28 34 46 62 58l14-16c6-8 14-10 22-6l34 16c12 6 14 16 8 28c-10 20-32 30-54 26c-74-12-134-70-146-142c-2-18 14-34 34-42Z',
        '#fff',
        '#fff',
      ),
  ],
  figma: [
    '#4b4b52',
    '#18181b',
    paint('M256 100h-52a52 52 0 0 0 0 104h52Z', '#ff6a45', '#f24e1e') +
      paint('M256 100h52a52 52 0 0 1 0 104h-52Z', '#ff9a86', '#ff7262') +
      paint('M256 204h-52a52 52 0 0 0 0 104h52Z', '#b77bff', '#a259ff') +
      paint(circle(308, 256, 52), '#52c9ff', '#1abcfe') +
      paint('M256 308h-52a52 52 0 1 0 52 52Z', '#3be28f', '#0acf83'),
  ],
};

const tile = ([
  from,
  to,
  inside,
]) => `<div class="tile" style="clip-path:path('${squircle}');background:linear-gradient(170deg,${from},${to})">
  <div class="layer" style="background:radial-gradient(110% 80% at 26% 0%,rgba(255,255,255,.42),transparent 62%)"></div>${inside}
  <svg viewBox="0 0 512 512"><defs><linearGradient id="r${++count}" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset=".3" stop-color="#fff" stop-opacity=".2"/><stop offset=".7" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".6"/></linearGradient></defs><path d="${squircle}" fill="none" stroke="url(#r${count})" stroke-width="11"/></svg></div>`;

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
for (const [name, icon] of Object.entries(ICONS)) {
  await page.setContent(
    `<style>body{margin:0;background:transparent}.tile{position:relative;width:512px;height:512px;overflow:hidden}.layer,svg{position:absolute;inset:0;width:512px;height:512px;transform-origin:256px 256px}</style>${tile(icon)}`,
  );
  const png = (await page.screenshot({ omitBackground: true })).toString('base64');
  const webp = await page.evaluate(
    async ([data, size]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(size, size);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, size, size);
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.92 });
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    [png, SAVED],
  );
  const { writeFile } = await import('node:fs/promises');
  await writeFile(`${OUT}/${name}.webp`, Buffer.from(webp));
}
await browser.close();
