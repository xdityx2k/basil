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
