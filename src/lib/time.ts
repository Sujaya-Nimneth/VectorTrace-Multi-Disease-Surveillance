export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

/** True when `iso` falls within the last `days` days (relative to `now`). */
export function withinWindow(iso: string, days: number, now: number = Date.now()): boolean {
  const age = now - +new Date(iso);
  return age >= 0 && age <= days * DAY_MS;
}

/** Local HH:MM:SS clock label for an ISO timestamp. */
export function formatClock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export function utcDay(timestamp: number) {
  return Math.floor(timestamp / DAY_MS);
}
export function inReportWindow(iso: string, days: number, now: number, offset = 0) {
  const timestamp = Date.parse(iso);
  const age = utcDay(now) - utcDay(timestamp);
  return timestamp <= now && age >= offset && age < offset + days;
}
