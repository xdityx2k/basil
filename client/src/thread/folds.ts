// What you folded away in a conversation. It is only about how you read, so it stays on this device.
import { create } from 'zustand';

const KEPT_AT = 'basil.folds';
/** The oldest are forgotten past this many. */
const MOST = 500;

function kept(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEPT_AT) ?? '[]') as string[];
  } catch {
    return [];
  }
}
const useFolds = create(() => ({ folded: new Set(kept()) as ReadonlySet<string> }));

export const useFolded = (id: string) => useFolds((s) => s.folded.has(id));
export const useAllFolded = (ids: string[]) => useFolds((s) => ids.length > 0 && ids.every((id) => s.folded.has(id)));

export function fold(ids: string[], on: boolean) {
  const folded = new Set(useFolds.getState().folded);
  for (const id of ids) {
    folded.delete(id);
    if (on) folded.add(id);
  }
  useFolds.setState({ folded });
  try {
    localStorage.setItem(KEPT_AT, JSON.stringify([...folded].slice(-MOST)));
  } catch {
    // A browser that keeps nothing still folds, until Basil is closed.
  }
}
