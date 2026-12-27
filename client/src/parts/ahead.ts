// Screens whose code arrives on its own, so the first one doesn't wait for all of them.
import { lazy, type ComponentType } from 'react';

/** React waits a third of a second before it shows something lazy, even when the code is there. So what has arrived is used as it is. */
export function ahead<K extends string>(load: Record<K, () => Promise<{ default: ComponentType }>>) {
  const ids = Object.keys(load) as K[];
  const arrived: Partial<Record<K, ComponentType>> = {};
  const shown: Partial<Record<K, ComponentType>> = {};
  return {
    ids,
    fetch: () => Promise.all(ids.map(async (id) => (arrived[id] = (await load[id]()).default))),
    screen: (id: K) => (shown[id] ??= arrived[id] ?? lazy(load[id])),
  };
}
