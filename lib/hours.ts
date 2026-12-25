/* Mom's calling hours, always in India time. Shared by the app and the server. */
export const HOURS = ['11 am to 1 pm', '5 to 8 pm', '8 to 9 pm'] as const;
const RANGE: Record<string, [number, number]> = { '11 am to 1 pm': [11, 13], '5 to 8 pm': [17, 20], '8 to 9 pm': [20, 21] };
const IST = 330 * 60_000;
const DAY = 86_400_000;
const range = (hours: string) => RANGE[hours] ?? RANGE['5 to 8 pm'];
const hourName = (h: number) => `${h > 12 ? h - 12 : h} ${h < 12 ? 'am' : 'pm'}`;

/** Minutes since midnight where she is. */
const minutesThere = (now: number) => Math.floor(((now + IST) % DAY) / 60_000);

export function inHours(hours: string, now = Date.now()) {
  const [from, to] = range(hours);
  const m = minutesThere(now);
  return m >= from * 60 && m < to * 60;
}

/** The next good moment to ring her: an hour from now if she is still free then, or when her hours next open. */
export function nextSlot(hours: string, now = Date.now()) {
  const [from, to] = range(hours);
  const midnight = Math.floor((now + IST) / DAY) * DAY - IST;
  const today = Math.max(from, Math.ceil((minutesThere(now) + 60) / 60));
  const [at, day, h] = today < to ? [midnight + today * 3_600_000, 'Today', today] : [midnight + DAY + from * 3_600_000, 'Tomorrow', from];
  return { at, label: `${day} at ${hourName(h as number)}` };
}

export function timeThere(now = Date.now()) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(now);
}
