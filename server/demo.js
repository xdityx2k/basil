// Fills an empty Basil with the example tickets, so there is something to look at. Does nothing if any ticket exists.
import fs from 'node:fs';
import { SHARED } from './db.js';

export function fillDemo({ db }) {
  if (db.docs.all('tickets').length) return false;
  const d = JSON.parse(fs.readFileSync(new URL('../web/data/sample.json', import.meta.url))), day = new Date(), names = new Map(d.people.map((p) => [p.id, p.name]));
  const today = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  for (const coll of SHARED) for (const { id, ...x } of d[coll] || []) {
    if (x.who) x.who = names.get(x.who) || x.who;
    if (x.by) x.by = names.get(x.by) || x.by;
    if (coll === 'goals') x.day = today;
    db.docs.save(coll, id, x);
  }
  return true;
}
