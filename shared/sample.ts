// The example data was written on one day. Its dates are moved so that it always looks like this week.
const WRITTEN = Date.parse('2026-12-26T14:00:00Z');
const DAY = 864e5;

export function recent(json: string) {
  const days = Math.floor((Date.now() - WRITTEN) / DAY);
  return json.replace(/"(\d{4}-\d\d-\d\d)(T[\d:.]+Z)?"/g, (_, day: string, time = '') => {
    const moved = new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);
    return `"${moved}${time}"`;
  });
}
