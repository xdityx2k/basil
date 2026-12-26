// Example data for trying Basil without a server. Nothing you change is kept.
import { S, emit, today } from './store.js';
export async function sampleBackend() {
  return {
    kind: 'sample',
    upload: async (file) => URL.createObjectURL(file),
    async start() {
      const d = await fetch('data/sample.json').then((r) => r.json()).catch(() => ({}));
      Object.assign(S, d);
      S.goals = (S.goals || []).map((g) => ({ ...g, day: today() }));
      S.ready = true; if (window.claude?.use) S.note = 'Showing example data. Changes here won’t be saved.';
      emit();
    },
  };
}
