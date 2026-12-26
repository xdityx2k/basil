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
/** "Fri 2 Jan", from 2027-01-02. */
export const shortDate = (day: string) =>
  new Date(`${day}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
