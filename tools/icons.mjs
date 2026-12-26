// Draws Basil's icons and saves them to client/public/icons. Run it with: npm run icons
//
// Like the icons on a Mac: a softly lit tile and one plain object, seen from the front. Everything is an SVG path on a 512 grid,
// and the browser only turns it into pictures.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const OUT = process.argv[2] ?? fileURLToPath(new URL('../client/public/icons', import.meta.url));
const SAVED = 256;

/* --- shapes --- */
const round = (n) => +n.toFixed(1);
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const box = (x, y, w, h, r) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const around = (steps, at) => Array.from({ length: steps }, (_, i) => at((i / steps) * 2 * Math.PI, i));
const TILE = `M${around(240, (a) => {
  const side = (v) => round(256 + 246 * Math.sign(v) * Math.abs(v) ** (2 / 5));
  return `${side(Math.cos(a))} ${side(Math.sin(a))}`;
}).join('L')}Z`;
/** A cog's outline: every tooth is narrower at the tip than at the foot. */
const cog = (teeth, tip, foot) => {
  const step = (2 * Math.PI) / teeth;
  const spot = (a, r) => `${round(256 + r * Math.sin(a))} ${round(256 - r * Math.cos(a))}`;
  const tooth = (a) => [spot(a - step * 0.27, foot), spot(a - step * 0.17, tip), spot(a + step * 0.17, tip), spot(a + step * 0.27, foot)];
  return `M${around(teeth, tooth).flat().join('L')}Z`;
};
const ticket = (x, y, w, h, notch) => {
  const [r, side] = [30, h / 2 - notch - 30];
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${side}a${notch} ${notch} 0 0 0 0 ${2 * notch}v${side}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${-side}a${notch} ${notch} 0 0 0 0 ${-2 * notch}v${-side}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
};
const HOUSE =
  'M232 112a36 36 0 0 1 48 0L402 219a20 20 0 0 1-13 35H376V366a32 32 0 0 1-32 32H168a32 32 0 0 1-32-32V254H123a20 20 0 0 1-13-35Z';
const CLOUD = 'M164 392a72 72 0 0 1-10-143a100 100 0 0 1 190-26a86 86 0 0 1 22 169Z';
const LEAF = 'M126 386C92 228 196 118 396 116C410 316 300 428 160 398Z';
const SPARK = 'M256 98c13 106 52 145 158 158c-106 13-145 52-158 158c-13-106-52-145-158-158c106-13 145-52 158-158Z';
const BUBBLE = 'M258 104a150 150 0 1 1-72 281l-78 23l23-77a150 150 0 0 1 127-227Z';
const PHONE =
  'M208 180c10-6 19-4 25 8l16 33c4 10 2 16-5 24l-11 12c14 27 33 45 60 57l14-16c6-8 13-10 22-6l33 16c12 6 14 15 8 27c-10 20-31 30-53 26c-72-12-130-68-142-138c-2-18 14-33 33-43Z';
const NOTE_SIGN = 'M206 152a18 18 0 0 1 14-17l132-30a18 18 0 0 1 22 18V322a56 48 0 1 1-40-46V186L246 206V362a56 48 0 1 1-40-46Z';

/* --- paint --- */
let count = 0;
const down = (id, from, to) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
/** A solid thing: a soft shadow under it, a gentle fall of light, and a bright upper edge. */
const solid = (d, from, to, { shadow = 0.24, edge = 0.75, rule = 'nonzero' } = {}) => {
  const id = `s${count++}`;
  return `<defs>${down(id, from, to)}<clipPath id="${id}c"><path d="${d}" clip-rule="${rule}"/></clipPath></defs>
    <path d="${d}" fill-rule="${rule}" fill="#000" opacity="${shadow}" filter="url(#far)" transform="translate(0 13)"/>
    <path d="${d}" fill-rule="${rule}" fill="#000" opacity="${shadow * 0.8}" filter="url(#near)" transform="translate(0 4)"/>
    <path d="${d}" fill-rule="${rule}" fill="url(#${id})"/>
    <g clip-path="url(#${id}c)"><path d="${d}" fill="none" stroke="url(#rim)" stroke-width="7" opacity="${edge}"/></g>`;
};
const flat = (d, colour, opacity = 1) => `<path d="${d}" fill="${colour}" opacity="${opacity}"/>`;
const line = (d, colour, width, opacity = 1) =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
const turned = (degrees, inside) => `<g transform="rotate(${degrees} 256 256)">${inside}</g>`;
const moved = (x, y, scale, inside) => `<g transform="translate(${x} ${y}) scale(${scale})">${inside}</g>`;

/* --- the icons: the top and bottom colour of the tile, and what is on it --- */
const DAYS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => ({ x: 128 + (n % 4) * 85, y: 268 + Math.floor(n / 4) * 70, n }));
const ICONS = {
  home: ['#ffffff', '#e9ebf0', solid(HOUSE, '#ffb648', '#ff7a1a') + flat('M222 398V318a34 34 0 0 1 68 0V398Z', '#fff', 0.95)],
  today: [
    '#ffffff',
    '#eceef2',
    `<path d="M0 0H512V178H0Z" fill="url(#red)"/><path d="M0 178H512" stroke="#000" stroke-opacity=".12" stroke-width="3"/>` +
      [168, 344].map((x) => solid(box(x - 13, 74, 26, 62, 13), '#ffffff', '#ffe1de', { shadow: 0.2 })).join('') +
      DAYS.map(({ x, y, n }) => (n === 6 ? solid(circle(x, y, 33), '#ff6a5e', '#f4281d') : flat(circle(x, y, 19), '#c3c7d0'))).join(''),
  ],
  inbox: [
    '#4fc3ff',
    '#0a62f0',
    solid(box(88, 142, 336, 232, 40), '#ffffff', '#dfeaf9') +
      line('M104 362L212 262M408 362L300 262', '#a9c3e6', 9) +
      `<path d="M100 164C108 150 118 144 134 144H378C394 144 404 150 412 164L282 272a40 40 0 0 1-52 0Z" fill="#000" opacity=".2" filter="url(#near)" transform="translate(0 7)"/>` +
      `<path d="M100 164C108 150 118 144 134 144H378C394 144 404 150 412 164L282 272a40 40 0 0 1-52 0Z" fill="url(#paper)"/>`,
  ],
  tickets: [
    '#ffc93c',
    '#ff8a00',
    turned(
      -14,
      solid(ticket(92, 160, 328, 192, 27), '#ffffff', '#ffeed6') +
        line('M312 192V194M312 224V226M312 256V258M312 288V290M312 320V322', '#f0a13a', 11) +
        line('M156 258L188 290L250 222', '#ff8a00', 25),
    ),
  ],
  overview: [
    '#8f7bff',
    '#4a2be0',
    solid(box(104, 132, 190, 66, 33), '#ffffff', '#e8e3ff') +
      solid(box(172, 223, 236, 66, 33), '#8ff0c0', '#33c983') +
      solid(box(140, 314, 158, 66, 33), '#ffd98a', '#ffab2e'),
  ],
  notes: [
    '#ffffff',
    '#e8eaee',
    [96, 160, 224, 288, 352, 416].flatMap((x) => [96, 160, 224, 288, 352, 416].map((y) => flat(circle(x, y, 5), '#c4c9d2'))).join('') +
      turned(-9, solid(box(104, 112, 214, 214, 16), '#8fd0ff', '#4aa5f7')) +
      turned(
        6,
        solid('M186 164H396a14 14 0 0 1 14 14V326L340 396H186a14 14 0 0 1-14-14V178a14 14 0 0 1 14-14Z', '#ffe566', '#ffcb1f') +
          solid('M410 326H354a14 14 0 0 0-14 14V396Z', '#fff3b0', '#f2b600', { shadow: 0.16 }) +
          line('M212 220H366M212 262H366M212 304H300', '#a87800', 13, 0.55),
      ),
  ],
  settings: [
    '#e3e6eb',
    '#8e949f',
    solid(`${cog(32, 188, 168)}${circle(256, 256, 138)}`, '#6d727c', '#3b3f47', { rule: 'evenodd', edge: 0.55 }) +
      solid(`${circle(256, 256, 150)}${circle(256, 256, 122)}`, '#f4f5f7', '#b9bec7', { rule: 'evenodd', shadow: 0.3 }) +
      [0, 60, 120].map((a) => turned(a, solid(box(244, 126, 24, 260, 8), '#7a808b', '#565b65', { shadow: 0.2, edge: 0.4 }))).join('') +
      solid(cog(18, 82, 68), '#6d727c', '#41454e', { edge: 0.5 }) +
      solid(circle(256, 256, 50), '#f6f7f9', '#b4bac4') +
      solid(circle(256, 256, 19), '#5a5f69', '#3b3f47', { shadow: 0, edge: 0.3 }),
  ],
  toss: [
    '#8ee6d8',
    '#12a594',
    solid('M132 250H380L356 404a32 32 0 0 1-32 27H188a32 32 0 0 1-32-27Z', '#ffffff', '#d6efeb') +
      line('M200 292L210 390M256 292V390M312 292L302 390', '#0f8f80', 11, 0.4) +
      solid(box(112, 226, 288, 40, 20), '#ffffff', '#e2f5f2') +
      turned(12, solid('M222 92L270 80L318 104L336 150L316 196L262 206L214 186L200 136Z', '#fff6d8', '#ffd45e')) +
      turned(12, line('M222 92L262 130L318 104M262 130L250 176L214 186M250 176L316 196M262 130L200 136', '#c98d12', 6, 0.55)),
  ],
  weather: ['#4aa8ff', '#1560e0', solid(circle(328, 184, 78), '#ffe36a', '#ffb300') + solid(CLOUD, '#ffffff', '#dcebff')],
  music: ['#ff6b81', '#f5143c', solid(NOTE_SIGN, '#ffffff', '#ffe3e8')],
  agents: [
    '#c08bff',
    '#5b2be8',
    moved(-26, 14, 0.94, solid(SPARK, '#ffffff', '#ecdfff')) + moved(268, 40, 0.34, solid(SPARK, '#ffffff', '#ecdfff')),
  ],
  basil: ['#ffffff', '#e6efe2', solid(LEAF, '#7ddc5a', '#1f9a3f') + line('M146 398C196 322 254 256 334 194', '#ffffff', 13, 0.85)],
  tomato: [
    '#ffffff',
    '#f0e9e7',
    solid('M256 168c44-22 148-24 148 102c0 92-72 140-148 140s-148-48-148-140c0-126 104-124 148-102Z', '#ff7a5c', '#e2220f') +
      solid(
        'M256 186c-30 26-70 24-92 4c30-4 48-14 60-30c-14-10-22-26-22-44c24 4 42 16 54 34c12-18 30-30 54-34c0 18-8 34-22 44c12 16 30 26 60 30c-22 20-62 22-92-4Z',
        '#6fd06a',
        '#238a38',
      ),
  ],
  whatsapp: ['#6cec86', '#0fae47', solid(`${BUBBLE}${PHONE}`, '#ffffff', '#e4fbea', { rule: 'evenodd' })],
  figma: [
    '#48484f',
    '#1a1a1e',
    solid('M256 106h-50a50 50 0 0 0 0 100h50Z', '#ff6a45', '#f24e1e', { edge: 0.4 }) +
      solid('M256 106h50a50 50 0 0 1 0 100h-50Z', '#ff9a86', '#ff7262', { edge: 0.4 }) +
      solid('M256 206h-50a50 50 0 0 0 0 100h50Z', '#b77bff', '#a259ff', { edge: 0.4 }) +
      solid(circle(306, 256, 50), '#53cbff', '#1abcfe', { edge: 0.4 }) +
      solid('M256 306h-50a50 50 0 1 0 50 50Z', '#3fdc9a', '#0acf83', { edge: 0.4 }),
  ],
};

const picture = ([top, bottom, inside]) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs>
  ${down('tile', top, bottom)}${down('red', '#ff6257', '#f0281c')}${down('paper', '#ffffff', '#eef4fc')}${down('rim', '#ffffff', '#ffffff22')}
  <linearGradient id="lip" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".85"/><stop offset=".35" stop-color="#fff" stop-opacity=".1"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>
  <filter id="far" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="13"/></filter>
  <filter id="near" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="4"/></filter>
  <clipPath id="shape"><path d="${TILE}"/></clipPath></defs>
  <g clip-path="url(#shape)"><path d="${TILE}" fill="url(#tile)"/>${inside}<path d="${TILE}" fill="none" stroke="url(#lip)" stroke-width="7"/></g></svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
await Promise.all(
  Object.entries(ICONS).map(async ([name, icon]) => {
    const webp = await page.evaluate(
      async ([svg, size]) => {
        const drawn = Object.assign(new Image(), { src: `data:image/svg+xml,${encodeURIComponent(svg)}` });
        await drawn.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
        const pen = canvas.getContext('2d');
        pen.imageSmoothingQuality = 'high';
        pen.drawImage(drawn, 0, 0, size, size);
        return canvas.toDataURL('image/webp', 0.94).split(',')[1];
      },
      [picture(icon), SAVED],
    );
    await writeFile(`${OUT}/${name}.webp`, Buffer.from(webp, 'base64'));
  }),
);
await browser.close();
