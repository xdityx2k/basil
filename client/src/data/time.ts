export const now = () => new Date().toISOString();
/** 2026-12-26, in the person's own time zone. */
export const dayOf = (d = new Date()) => d.toLocaleDateString('en-CA');
export function when(iso?: string) {
  const d = new Date(iso ?? '');
  if (isNaN(d.getTime())) return '';
  const days = Math.round((Date.parse(dayOf()) - Date.parse(dayOf(d))) / 864e5);
  if (days === 0) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  });
}
/** WhatsApp pastes keep the time as it was written; everything else is a full date. */
export const stamp = (t = '') => (/^\d{4}-\d\d-\d\dT/.test(t) ? when(t) : t);
export const longDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
/** How long something has taken, in the largest unit that fits: "20 min", "5 hours", "3 days". */
export function span(from: string, to = now()) {
  const minutes = Math.max(0, (Date.parse(to) - Date.parse(from)) / 60_000);
  const [n, unit] = minutes < 60 ? [minutes, 'min'] : minutes < 1440 ? [minutes / 60, 'hour'] : [minutes / 1440, 'day'];
  const whole = Math.max(1, Math.floor(n));
  return `${whole} ${unit}${whole === 1 || unit === 'min' ? '' : 's'}`;
}
const DAY = 864e5;
/** The day some days before or after another. */
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
/** "today", "tomorrow", "in 3 days", "2 days ago". */
export function dayAway(day: string) {
  const n = daysBetween(dayOf(), day);
  if (n === 0) return 'today';
  if (Math.abs(n) === 1) return n > 0 ? 'tomorrow' : 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
/** The shortest way to say how long ago: "now", "5m", "3h", "2d", "4w". */
export function ago(iso: string) {
  const m = Math.max(0, (Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return 'now';
  if (m < 60) return `${Math.floor(m)}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  return m < 10080 ? `${Math.floor(m / 1440)}d` : `${Math.floor(m / 10080)}w`;
}
/** "2 Jan", from 2027-01-02. */
export const dayMonth = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
/** "Fri 2 Jan", from 2027-01-02. */
export const shortDate = (day: string) =>
  new Date(`${day}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/* Months, with weeks that start on Monday. */
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const at = (day: string) => new Date(`${day}T12:00`);
/** 0 for Monday, 6 for Sunday. */
export const weekday = (day: string) => (at(day).getDay() + 6) % 7;
export const firstOf = (day: string) => `${day.slice(0, 8)}01`;
export function stepMonth(day: string, n: number) {
  const d = at(firstOf(day));
  d.setMonth(d.getMonth() + n);
  return dayOf(d);
}
export const monthName = (day: string) => at(day).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
/** Every week that has a day of this month in it, as seven days each. */
export function weeksOf(month: string): string[][] {
  const start = addDays(month, -weekday(month));
  const count = Math.ceil((weekday(month) + daysBetween(month, stepMonth(month, 1))) / 7);
  return Array.from({ length: count }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
}
