// Fills an empty Basil with example tickets, so there is something to look at. Does nothing if any ticket exists.
import { recent } from '../shared/sample.ts';
import fs from 'node:fs';
import { SHARED } from '../shared/model.ts';
import type { Store } from './docs.ts';

export async function fillDemo(store: Store) {
  const sample = JSON.parse(recent(fs.readFileSync(new URL('../client/public/data/sample.json', import.meta.url), 'utf8')));
  const names = new Map<string, string>(sample.people.map((p: { id: string; name: string }) => [p.id, p.name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  const day = new Date().toLocaleDateString('en-CA');
  return store.change(async (w) => {
    if ((await w.all('tickets')).length) return false;
    for (const coll of SHARED) {
      // The people in the examples have no accounts to talk with.
      if (coll === 'letters') continue;
      for (const { id, ...x } of sample[coll] ?? []) {
        if (x.who) x.who = nameOf(x.who);
        if (x.by) x.by = nameOf(x.by);
        if (coll === 'projects') x.team = x.team.map(nameOf);
        // The people in the examples have no accounts to share with.
        if (coll === 'boards') x.people = {};
        if (coll === 'goals') x.day = day;
        await w.save(coll, id, x);
      }
    }
    return true;
  });
}
