const DAY = 86_400_000;

export const BREAK_START = process.env.NEXT_PUBLIC_BREAK_START || "2026-12-12";
export const BREAK_END = process.env.NEXT_PUBLIC_BREAK_END || "2027-01-18";

export const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const toMs = (d: string) => Date.parse(d + "T00:00:00Z");
export const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fromMs(toMs(d) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);

export function dayList(start = BREAK_START, end = BREAK_END): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Today where this person is, as YYYY-MM-DD. */
export const localToday = () => new Date().toLocaleDateString("en-CA");

/** The days still worth showing: from today (or the start of break) to the end of break. */
export function daysLeft(today: string): string[] {
  const start = today > BREAK_START ? today : BREAK_START;
  return dayList(start < BREAK_END ? start : BREAK_END);
}

export function fmt(d: string, withWeekday = false) {
  return new Date(toMs(d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    weekday: withWeekday ? "short" : undefined,
    timeZone: "UTC",
  });
}

export const fmtRange = (a: string, b: string) => (a === b ? fmt(a) : `${fmt(a)} – ${fmt(b)}`);

/** Inclusive overlap of two date ranges, or null. ISO strings compare correctly as text. */
export function overlap(aS: string, aE: string, bS: string, bE: string): [string, string] | null {
  const s = aS > bS ? aS : bS;
  const e = aE < bE ? aE : bE;
  return s <= e ? [s, e] : null;
}
