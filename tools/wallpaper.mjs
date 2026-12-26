// Draws the two wallpapers: soft folds of colour, one for day and one for night.
// Run `node tools/wallpaper.mjs`. It needs Playwright with Chromium.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const [W, H] = [2560, 1600];
/** Each fold: the curve along its top edge, and its colours from the lit side to the far side. */
const FOLDS = [
  'M0 520C420 250 820 640 1240 520S2060 90 2560 330',
  'M0 800C360 980 760 560 1220 690S2010 1010 2560 610',
  'M0 1010C520 760 900 1130 1400 1030S2140 730 2560 940',
  'M0 1330C380 1060 840 1300 1300 1290S2080 1010 2560 1210',
  'M0 1480C500 1390 900 1560 1420 1500S2180 1330 2560 1440',
];
const LOOKS = {
  day: {
    sky: ['#bfe3ff', '#f2d9f3'],
    folds: [
      ['#8fd0ff', '#a7b4ff', '#e6b6f2'],
      ['#49b3f5', '#6b8bf7', '#c48af0'],
      ['#2f8fee', '#6a6ff0', '#e58acb'],
      ['#2368d8', '#6d57dd', '#f29bb6'],
      ['#1b4fb8', '#5a45c4', '#d873b0'],
    ],
    light: 0.55,
  },
  night: {
    sky: ['#0b1030', '#1b1440'],
    folds: [
      ['#142058', '#231d63', '#3b1f63'],
      ['#173a86', '#2c2b86', '#57297d'],
      ['#154a9c', '#3a2f97', '#74307f'],
      ['#10357c', '#33257d', '#5b2569'],
      ['#0a1f52', '#1e1857', '#38184a'],
    ],
    light: 0.2,
  },
};
const drawing = ({ sky, folds, light }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sky" x2="1" y2="1"><stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
    ${folds
      .map(
        (c, i) => `<linearGradient id="f${i}" x1="0" y1="0" x2="1" y2="0.35">
          <stop stop-color="${c[0]}"/><stop offset="0.5" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>`,
      )
      .join('')}
    <linearGradient id="deep" x2="0" y2="1"><stop offset="0.35" stop-opacity="0"/><stop offset="1" stop-color="#0a0a40" stop-opacity="0.28"/></linearGradient>
    <filter id="far" filterUnits="userSpaceOnUse" x="0" y="-400" width="${W}" height="${H + 800}"><feGaussianBlur stdDeviation="46"/></filter>
    <filter id="near" filterUnits="userSpaceOnUse" x="0" y="-400" width="${W}" height="${H + 800}"><feGaussianBlur stdDeviation="9"/></filter>
    ${FOLDS.map((d, i) => `<clipPath id="c${i}"><path d="${d}V${H}H0Z"/></clipPath>`).join('')}
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  ${FOLDS.map(
    (d, i) => `
    <path d="${d}V${H}H0Z" fill="#14105a" opacity="0.3" filter="url(#far)" transform="translate(0 -14)"/>
    <path d="${d}V${H}H0Z" fill="url(#f${i})"/>
    <g clip-path="url(#c${i})">
      <path d="${d}" fill="none" stroke="#fff" stroke-width="150" opacity="${light * 0.6}" filter="url(#far)"/>
      <path d="${d}" fill="none" stroke="#fff" stroke-width="12" opacity="${light}" filter="url(#near)"/>
    </g>`,
  ).join('')}
  <rect width="${W}" height="${H}" fill="url(#deep)"/>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
for (const [name, look] of Object.entries(LOOKS)) {
  await page.setContent(`<style>body{margin:0}</style>${drawing(look)}`);
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  const webp = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.86).split(',')[1];
  }, png);
  await writeFile(new URL(`../client/public/img/${name}.webp`, import.meta.url), Buffer.from(webp, 'base64'));
}
await browser.close();
