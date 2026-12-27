import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'vitest';

// Styles are shared by the whole page, so two parts of it that use the same name for different things get each other's.
const FOLDER = new URL('../client/src/styles/', import.meta.url);
const SHARED = ['base.css', 'controls.css', 'small.css'];
/** A menu and a card look alike wherever they are, on purpose. */
const ALIKE = ['menu', 'card'];

const files = fs
  .readdirSync(FOLDER)
  .filter((f) => !SHARED.includes(f))
  .map((name) => ({ name, css: fs.readFileSync(new URL(name, FOLDER), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));

/** The file each class has rules of its own in, such as `.card { … }`. */
const homes = new Map<string, Set<string>>();
for (const { name, css } of files)
  for (const [, c] of css.matchAll(/^\.([\w-]+)\s*[,{]/gm)) homes.set(c!, (homes.get(c!) ?? new Set()).add(name));

test('a class belongs to one file', () => {
  const twice = [...homes]
    .filter(([c, where]) => where.size > 1 && !ALIKE.includes(c))
    .map(([c, where]) => `.${c} in ${[...where].join(' and ')}`);
  assert.deepEqual(twice, []);
});

test('a class of its own is not also a state of something in another file', () => {
  const mixed = files.flatMap(({ name, css }) =>
    [...css.matchAll(/\.([\w-]+)\.([\w-]+)/g)]
      .filter(([, of, state]) => of !== state && !state!.startsWith('is-') && homes.has(state!) && !homes.get(state!)!.has(name))
      .map(([both]) => `${both} in ${name}, and .${both.split('.')[2]} in ${[...homes.get(both.split('.')[2]!)!].join(' and ')}`),
  );
  assert.deepEqual([...new Set(mixed)], []);
});
