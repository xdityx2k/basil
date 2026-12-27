// Draws Basil's icons and saves them to client/public/icons. Run it with: npm run icons
//
// Each one is a colourful tile with a few plain shapes stacked on it, the ones in front made of glass. The browser really blurs what
// lies behind that glass, which is slow, so it happens once, here, and the app only ever shows finished pictures.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const OUT = process.argv[2] ?? fileURLToPath(new URL('../client/public/icons', import.meta.url));
const SIZE = 512;
const SAVED = 192;

/* --- shapes, as SVG paths on a 512 grid --- */
const round = (n) => +n.toFixed(1);
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const box = (x, y, w, h, r) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const around = (steps, at) => Array.from({ length: steps }, (_, i) => at((i / steps) * 2 * Math.PI));
const TILE = `M${around(240, (a) => {
  const side = (v) => round(256 + 250 * Math.sign(v) * Math.abs(v) ** (2 / 5));
  return `${side(Math.cos(a))} ${side(Math.sin(a))}`;
}).join('L')}Z`;
/** A cog's outline: every tooth is narrower at the tip than at the foot. */
const cog = (teeth, tip, foot) => {
  const step = (2 * Math.PI) / teeth;
  const spot = (a, r) => `${round(256 + r * Math.sin(a))} ${round(256 - r * Math.cos(a))}`;
  const tooth = (a) => [spot(a - step * 0.3, foot), spot(a - step * 0.17, tip), spot(a + step * 0.17, tip), spot(a + step * 0.3, foot)];
  return `M${around(teeth, tooth).flat().join('L')}Z`;
};
const ticket = (x, y, w, h, notch) => {
  const [r, side] = [34, h / 2 - notch - 34];
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${side}a${notch} ${notch} 0 0 0 0 ${2 * notch}v${side}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${-side}a${notch} ${notch} 0 0 0 0 ${-2 * notch}v${-side}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
};
const HOUSE =
  'M229 116a42 42 0 0 1 54 0L404 218a25 25 0 0 1-16 44H380V356a44 44 0 0 1-44 44H176a44 44 0 0 1-44-44V262H124a25 25 0 0 1-16-44Z';
const TRAY = 'M92 268h92c14 0 21 9 27 22c8 17 22 27 45 27s37-10 45-27c6-13 13-22 27-22h92v72a64 64 0 0 1-64 64H156a64 64 0 0 1-64-64Z';
const FOLDER_BACK = 'M96 168a44 44 0 0 1 44-44h74c14 0 24 5 33 15l18 21h107a44 44 0 0 1 44 44v136H96Z';
const CLOUD = 'M160 396a78 78 0 0 1-10-155a106 106 0 0 1 200-28a92 92 0 0 1 24 183Z';
const LEAF = 'M118 388C84 226 192 112 398 110C412 318 300 430 154 400Z';
const SPARK = 'M256 92c14 108 54 150 164 164c-110 14-150 56-164 164c-14-108-54-150-164-164c110-14 150-56 164-164Z';
const BUBBLE = 'M258 100a154 154 0 1 1-74 289l-80 23l23-79a154 154 0 0 1 131-233Z';
const PHONE =
  'M208 180c10-6 19-4 25 8l16 33c4 10 2 16-5 24l-11 12c14 27 33 45 60 57l14-16c6-8 13-10 22-6l33 16c12 6 14 15 8 27c-10 20-31 30-53 26c-72-12-130-68-142-138c-2-18 14-33 33-43Z';
const NOTE_SIGN = 'M204 158a24 24 0 0 1 19-23l126-29a24 24 0 0 1 29 23V320a60 52 0 1 1-46-50V194L250 212V360a60 52 0 1 1-46-50Z';
const BIN = 'M124 244H388L364 398a40 40 0 0 1-40 34H188a40 40 0 0 1-40-34Z';

/* --- materials --- */
let count = 0;
const svg = (inside, style = '') => `<svg viewBox="0 0 512 512" style="${style}">${inside}</svg>`;
const fade = (id, from, to) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`;
const flat = (d, colour, opacity = 1) => svg(`<path d="${d}" fill="${colour}" opacity="${opacity}"/>`);
const line = (d, colour, width, opacity = 1) =>
  svg(
    `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`,
  );
const shadow = (d, depth, rule) =>
  svg(
    `<path d="${d}" fill-rule="${rule}" fill="#000"/>`,
    `filter:blur(${depth}px);opacity:.26;transform:translateY(${round(depth * 0.9)}px)`,
  );
/** Light from straight above: it catches the upper edge, and a little of it comes back from the lower one. */
const lit = (d, strength, rule) => {
  const id = `l${count++}`;
  return svg(`<defs><clipPath id="${id}c"><path d="${d}" clip-rule="${rule}"/></clipPath>
    <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".22" stop-color="#fff" stop-opacity=".22"/><stop offset=".74" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".6"/></linearGradient></defs>
    <path clip-path="url(#${id}c)" d="${d}" fill="none" stroke="url(#${id})" stroke-width="9" opacity="${strength}"/>`);
};
const solid = (d, from, to, { rule = 'nonzero', edge = 0.6, depth = 9 } = {}) => {
  const id = `s${count++}`;
  return `${shadow(d, depth, rule)}${svg(`${fade(id, from, to)}<path d="${d}" fill="url(#${id})" fill-rule="${rule}"/>`)}${lit(d, edge, rule)}`;
};
/** `from` and `to` tint it, and are see-through themselves. */
const glass = (d, from = '#ffffffd9', to = '#ffffff7a', { blur = 11, rule = 'nonzero', depth = 12 } = {}) =>
  `${shadow(d, depth, rule)}<div class="layer" style="clip-path:path(${rule},'${d}');backdrop-filter:blur(${blur}px) saturate(1.6);background:linear-gradient(${from},${to})"></div>${lit(d, 1, rule)}`;
const turned = (transform, inside) => `<div class="layer" style="transform:${transform}">${inside}</div>`;

/* --- the icons: the top and bottom colour of the tile, and what is on it --- */
const ICONS = {
  home: [
    '#3fe0b0',
    '#00a878',
    solid(circle(344, 176, 74), '#ffe45c', '#ffb300') + glass(HOUSE, '#ffffffe0', '#ffffff80') + solid(box(222, 296, 68, 104, 26), '#0fb386', '#008a63', { edge: 0.35, depth: 4 }),
  ],
  inbox: [
    '#35b4ff',
    '#0062f5',
    solid(box(136, 98, 240, 236, 44), '#ffffff', '#dcecff') + line('M190 192L232 234L322 146', '#0a7bff', 30) + glass(TRAY, '#e4f3ffd4', '#8cc6ff96'),
  ],
  tickets: [
    '#a45cff',
    '#5a1fe6',
    turned('rotate(-16deg) translate(-14px,-34px)', solid(ticket(96, 150, 320, 188, 26), '#ff7ac4', '#ff2f92')) +
      turned('rotate(8deg) translate(8px,36px)', glass(ticket(92, 160, 328, 196, 27), '#ffffffdb', '#ffffff80') + line('M168 232H292M168 284H240', '#6a2ee8', 22, 0.85)),
  ],
  projects: [
    '#ff7a8f',
    '#f0173f',
    solid(FOLDER_BACK, '#ffd9df', '#ff9fae') + solid(box(134, 164, 244, 170, 26), '#fff2a8', '#ffcf33', { depth: 6 }) + glass(box(80, 218, 352, 184, 46), '#ffffffd6', '#ffc2cc94'),
  ],
  notes: [
    '#ffe04a',
    '#ffae00',
    turned('rotate(-12deg) translate(-26px,-22px)', solid(box(122, 122, 232, 232, 38), '#4cc3ff', '#0a84ff')) +
      turned('rotate(7deg) translate(18px,16px)', glass(box(138, 138, 246, 246, 40), '#ffffffde', '#fff2c08f') + line('M192 296c22-66 48-66 50-16s26 50 48-4s40-32 46-4', '#e0407a', 24)),
  ],
  settings: [
    '#aab1bf',
    '#565d6b',
    glass(`${cog(12, 184, 150)}${circle(256, 256, 104)}`, '#ffffffd9', '#dfe4ec94', { rule: 'evenodd' }) +
      glass(`${circle(256, 256, 82)}${circle(256, 256, 36)}`, '#ffffffe6', '#ffffffa6', { rule: 'evenodd', depth: 7 }),
  ],
  weather: ['#4db5ff', '#0b63f0', solid(circle(330, 186, 92), '#ffe64f', '#ffa200') + glass(CLOUD, '#ffffffeb', '#d7ebffa3')],
  music: ['#ff5f7e', '#f5003d', solid(circle(330, 190, 96), '#ff9fc0', '#ff5c97', { edge: 0.4 }) + glass(NOTE_SIGN, '#fffffff2', '#ffffffb8')],
  toss: [
    '#54dbe8',
    '#0091b8',
    turned('rotate(12deg)', solid('M226 78L276 66L326 92L344 140L322 188L266 200L214 178L202 124Z', '#ffffff', '#d9edf2')) +
      turned('rotate(12deg)', line('M226 78L268 118L326 92M268 118L256 164L214 178M256 164L322 188', '#8fb9c4', 7)) +
      glass(BIN, '#ffffffc7', '#c4f5ff80') + glass(box(104, 220, 304, 46, 23), '#fffffff0', '#ffffffb3', { depth: 6 }),
  ],
  agents: ['#7f8bff', '#3a2bf0', solid(circle(352, 164, 58), '#ff9be8', '#ff3fc0') + glass(SPARK, '#fffffff0', '#dcd6ff9c')],
  basil: [
    '#b6f25c',
    '#2fae3a',
    turned('translate(56px,-34px) rotate(38deg) scale(.76)', solid(LEAF, '#1f9a45', '#0a6a2e')) +
      turned('translate(-14px,20px) scale(.92)', glass(LEAF, '#ffffffd9', '#d8ffb08f') + line('M134 400C184 324 250 254 336 194', '#1b8f3c', 15, 0.85)),
  ],
  tomato: [
    '#ff8d6e',
    '#e3200f',
    glass('M256 170c46-23 156-25 156 106c0 96-76 146-156 146s-156-50-156-146c0-131 110-129 156-106Z', '#ffffffc9', '#ffb7a680') +
      solid(
        'M256 186c-32 28-75 26-98 4c32-4 51-15 64-32c-15-11-23-28-23-47c25 4 44 17 57 36c13-19 32-32 57-36c0 19-8 36-23 47c13 17 32 28 64 32c-23 22-66 24-98-4Z',
        '#5ee06a',
        '#149138',
      ),
  ],
  whatsapp: ['#5ef07f', '#00b84a', glass(BUBBLE, '#ffffffe0', '#ffffff8a') + solid(PHONE, '#12c558', '#009a3c', { edge: 0.2, depth: 3 })],
  figma: [
    '#4b4b55',
    '#17171b',
    solid('M256 104h-50a51 51 0 0 0 0 102h50Z', '#ff6a45', '#f24e1e') +
      solid('M256 104h50a51 51 0 0 1 0 102h-50Z', '#ff9a86', '#ff7262') +
      solid('M256 206h-50a51 51 0 0 0 0 102h50Z', '#b77bff', '#a259ff') +
      solid(circle(306, 257, 51), '#53cbff', '#1abcfe') +
      solid('M256 308h-50a51 51 0 1 0 50 51Z', '#3fdc9a', '#0acf83'),
  ],
};

const picture = ([top, bottom, inside]) => `<style>body{margin:0;background:transparent}
  .tile{position:relative;width:512px;height:512px;overflow:hidden;clip-path:path('${TILE}');background:linear-gradient(${top},${bottom})}
  .layer,svg{position:absolute;inset:0;width:512px;height:512px;transform-origin:256px 256px}</style>
  <div class="tile">${inside}${lit(TILE, 0.85, 'nonzero')}</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
for (const [name, icon] of Object.entries(ICONS)) {
  await page.setContent(picture(icon));
  const png = (await page.screenshot({ omitBackground: true })).toString('base64');
  const webp = await page.evaluate(
    async ([data, size]) => {
      const drawn = Object.assign(new Image(), { src: `data:image/png;base64,${data}` });
      await drawn.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
      const pen = canvas.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(drawn, 0, 0, size, size);
      return canvas.toDataURL('image/webp', 0.93).split(',')[1];
    },
    [png, SAVED],
  );
  await writeFile(`${OUT}/${name}.webp`, Buffer.from(webp, 'base64'));
}
await browser.close();
