// Example data for trying Basil without a server. Nothing you change is kept.
import { recent } from '../../../shared/sample.ts';
import { dayOf } from './time.ts';
import { get, update, type Backend, type State } from './store.ts';

export const sampleBackend = (): Backend => ({
  kind: 'sample',
  setFace: async (face) => update({ people: get().people.map((p) => (p.id === get().me ? { ...p, face } : p)) }),
  upload: async (file) => URL.createObjectURL(file),
  async start() {
    const d: Partial<State> = await fetch('data/sample.json')
      .then((r) => r.text())
      .then((text) => JSON.parse(recent(text)))
      .catch(() => ({}));
    const goals = (d.goals ?? []).map((g) => ({ ...g, day: dayOf() }));
    update({ ...d, me: 'yash', goals, ready: true, warning: window.claude ? 'Showing example data. Changes here won’t be saved.' : '' });
  },
});
