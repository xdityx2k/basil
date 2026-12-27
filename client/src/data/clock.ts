import { useSyncExternalStore } from 'react';

const STEP = 5_000;
const listen = (f: () => void) => {
  const timer = setInterval(f, STEP);
  return () => clearInterval(timer);
};
export const useNow = (exact: number) => useSyncExternalStore(listen, () => Math.floor(Date.now() / exact) * exact);
/** The start of this quarter of an hour, so greetings and dates keep up with the day without drawing often. */
export const useHour = () => useNow(900_000);
